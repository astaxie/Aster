import { describe, expect, test, vi } from 'vitest';

import { McpAuthMode } from '../../shared/mcp/auth';
import { McpConnectorBuildError, McpTokenValueError } from '../../shared/mcp/marketplace';
import { bundledMarketplace } from '../data/mcpRegistry';
import type { McpMarketplaceServer, McpRegistryEntry } from '../types/mcp';
import {
  buildOAuthRegistryInstallData,
  buildRegistryRemoteServerData,
  convertMarketplaceToRegistry,
  getRegistryInstallDefaults,
  isOAuthRegistryEntry,
  isRemoteRegistryEntry,
} from './mcpMarketplaceInstall';
import {
  getRegistryEntryEndpointSummary,
  getRegistryEntryExamples,
  getRegistryEntryRequiredKeyCount,
} from './mcpRegistryPresentation';

// The three connectors used to verify remote installs end to end.
const tencentDocs: McpMarketplaceServer = {
  id: 'tencent-docs',
  name: 'Tencent Docs',
  name_zh: '腾讯文档',
  category: 'productivity',
  transportType: 'http',
  url: 'https://docs.qq.com/openapi/mcp',
  tokenSchema: {
    title: '腾讯文档授权',
    title_en: 'Tencent Docs access',
    docUrl: 'https://docs.qq.com/open/auth/mcp.html',
    fields: [{ key: 'TENCENT_DOCS_TOKEN', label: '访问令牌', label_en: 'Access token', type: 'password', required: true }],
  },
  tokenAuth: { headers: { Authorization: { field: 'TENCENT_DOCS_TOKEN' } } },
  examples_zh: ['把这周的会议纪要整理成一篇腾讯文档'],
  examples_en: ['Turn this week\'s meeting notes into a Tencent Docs document'],
};

const baiduMaps: McpMarketplaceServer = {
  id: 'baidu-maps',
  name: 'Baidu Maps',
  name_zh: '百度地图',
  category: 'data-api',
  transportType: 'http',
  url: 'https://mcp.map.baidu.com/mcp?ak=${BAIDU_MAP_AK}',
  tokenSchema: {
    fields: [{ key: 'BAIDU_MAP_AK', label: '服务端 AK', label_en: 'Server AK', type: 'password', required: true }],
  },
  requestTimeoutMs: 60000,
};

const notion: McpMarketplaceServer = {
  id: 'notion',
  name: 'Notion',
  category: 'productivity',
  transportType: 'http',
  url: 'https://mcp.notion.com/mcp',
  auth: 'oauth',
  allowedTools: ['notion-search', 'notion-fetch'],
  examples_en: ['Find my notes about the launch plan'],
};

const stdioEntry: McpMarketplaceServer = {
  id: 'tavily',
  name: 'Tavily',
  category: 'search',
  transportType: 'stdio',
  command: 'npx',
  defaultArgs: ['-y', 'tavily-mcp'],
  requiredEnvKeys: ['TAVILY_API_KEY'],
};

const convertOne = (server: McpMarketplaceServer): McpRegistryEntry => {
  const [entry] = convertMarketplaceToRegistry([server]);
  if (!entry) throw new Error(`${server.id} did not convert`);
  return entry;
};

describe('bundled marketplace installations', () => {
  const byId = new Map(bundledMarketplace.registry.map(entry => [entry.id, entry]));

  test.each([
    ['tencent-map', 'TENCENT_MAP_KEY', 'https://mcp.map.qq.com/mcp?key=example%2F%2B&format=0'],
    ['baidu-maps', 'BAIDU_MAP_AK', 'https://mcp.map.baidu.com/mcp?ak=example%2F%2B'],
  ])('%s requires a key and encodes its URL parameter', (id, field, url) => {
    const entry = byId.get(id)!;
    expect(buildRegistryRemoteServerData(entry, {})).toMatchObject({
      ok: false, fieldErrors: { [field]: McpTokenValueError.Required },
    });
    expect(buildRegistryRemoteServerData(entry, { [field]: 'example/+' })).toMatchObject({
      ok: true, data: { transportType: 'http', url, auth: McpAuthMode.None },
    });
  });

  test.each([
    ['canva', 'https://mcp.canva.cn/mcp'],
    ['tushare', 'https://api.tushare.pro/mcp/'],
    ['tencent-docs', 'https://docs.qq.com/openapi/mcp'],
    ['qq-mail', 'https://api.mail.qq.com/mcp'],
    ['tencent-survey', 'https://wj.qq.com/api/v2/mcp'],
    ['tencent-weiyun', 'https://www.weiyun.com/api/v3/mcpserver'],
    ['lexiang', 'https://mcp.lexiang-app.com/mcp'],
    ['flomo', 'https://flomoapp.com/mcp'],
    ['getnote', 'https://openapi.biji.com/mcp'],
    ['cnki-edu', 'https://gateway.cnki.net/yxrouter/yanxue-mcp-edu/mcpedu/mcp/edu'],
    ['qingflow', 'https://mcp.qingflow.com/mcp'],
    ['tianyancha', 'https://mcp.tianyancha.com/v1'],
    ['qixinhuiyan', 'https://mcp.qixin.com/mcp'],
    ['neodata', 'https://neodata.tencent.com/proxy/mcp'],
    ['westock', 'https://stockbuddy.qq.com/cgi/cgi-bin/openai/mcp/mcp'],
    ['morningstar', 'https://mcp.morningstar.cn/mcp'],
  ])('%s installs with the vendor OAuth endpoint', (id, url) => {
    const entry = byId.get(id)!;
    expect(isOAuthRegistryEntry(entry)).toBe(true);
    expect(buildOAuthRegistryInstallData(entry, { name: entry.name, description: '' })).toMatchObject({
      ok: true, data: { registryId: id, transportType: 'http', url, auth: McpAuthMode.OAuth },
    });
  });

  test('EdgeOne offers the single-page HTML preview tool without credentials', () => {
    const entry = byId.get('edgeone-pages')!;
    expect(buildRegistryRemoteServerData(entry, {})).toEqual({
      ok: true,
      data: { transportType: 'http', url: 'https://mcp-on-edge.edgeone.site/mcp-server', auth: McpAuthMode.None, headers: {} },
    });
    expect(getRegistryInstallDefaults(entry)).toEqual({ toolFilter: { include: ['deploy-html'] } });
  });
});

describe('convertMarketplaceToRegistry', () => {
  test('keeps stdio entries as before', () => {
    expect(convertOne(stdioEntry)).toEqual({
      id: 'tavily',
      name: 'Tavily',
      name_zh: undefined,
      icon: undefined,
      descriptionKey: '',
      description_zh: undefined,
      description_en: undefined,
      category: 'search',
      categoryKey: '',
      transportType: 'stdio',
      command: 'npx',
      defaultArgs: ['-y', 'tavily-mcp'],
      requiredEnvKeys: ['TAVILY_API_KEY'],
      optionalEnvKeys: undefined,
      kind: undefined,
    });
  });

  test('converts remote connectors and drops entries that do not validate', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const entries = convertMarketplaceToRegistry([
      tencentDocs,
      baiduMaps,
      notion,
      { ...tencentDocs, id: 'broken', tokenAuth: { headers: { Host: { field: 'TENCENT_DOCS_TOKEN' } } } },
    ]);
    expect(entries.map(entry => entry.id)).toEqual(['tencent-docs', 'baidu-maps', 'notion']);
    expect(entries.every(isRemoteRegistryEntry)).toBe(true);
    expect(entries.map(isOAuthRegistryEntry)).toEqual([false, false, true]);
    expect(entries[0]).toMatchObject({ command: '', defaultArgs: [] });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"broken"'));
    warn.mockRestore();
  });
});

describe('buildRegistryRemoteServerData', () => {
  test('Tencent Docs binds the token to Authorization', () => {
    expect(buildRegistryRemoteServerData(convertOne(tencentDocs), { TENCENT_DOCS_TOKEN: ' tok-123 ' })).toEqual({
      ok: true,
      data: {
        transportType: 'http',
        url: 'https://docs.qq.com/openapi/mcp',
        headers: { Authorization: 'tok-123' },
        auth: McpAuthMode.None,
        tokenValues: { TENCENT_DOCS_TOKEN: 'tok-123' },
      },
    });
  });

  test('Baidu Maps fills the URL template', () => {
    expect(buildRegistryRemoteServerData(convertOne(baiduMaps), { BAIDU_MAP_AK: 'ak/+=1' })).toEqual({
      ok: true,
      data: {
        transportType: 'http',
        url: 'https://mcp.map.baidu.com/mcp?ak=ak%2F%2B%3D1',
        headers: {},
        auth: McpAuthMode.None,
        tokenValues: { BAIDU_MAP_AK: 'ak/+=1' },
      },
    });
  });

  test('reports the empty required field', () => {
    expect(buildRegistryRemoteServerData(convertOne(baiduMaps), {})).toEqual({
      ok: false,
      code: McpConnectorBuildError.InvalidFields,
      fieldErrors: { BAIDU_MAP_AK: McpTokenValueError.Required },
    });
  });

  test('Notion carries no credentials and asks for OAuth', () => {
    expect(buildRegistryRemoteServerData(convertOne(notion), { ignored: 'x' })).toEqual({
      ok: true,
      data: {
        transportType: 'http',
        url: 'https://mcp.notion.com/mcp',
        headers: {},
        auth: McpAuthMode.OAuth,
      },
    });
  });
});

describe('install defaults and one-click OAuth installs', () => {
  test('maps allowedTools to toolFilter.include and passes timeouts', () => {
    expect(getRegistryInstallDefaults(convertOne(notion))).toEqual({
      toolFilter: { include: ['notion-search', 'notion-fetch'] },
    });
    expect(getRegistryInstallDefaults(convertOne(baiduMaps))).toEqual({ requestTimeoutMs: 60000 });
    expect(getRegistryInstallDefaults(convertOne(stdioEntry))).toEqual({});
  });

  test('builds the full create payload for an OAuth connector', () => {
    expect(buildOAuthRegistryInstallData(convertOne(notion), { name: 'Notion', description: 'Notes' })).toEqual({
      ok: true,
      data: {
        name: 'Notion',
        description: 'Notes',
        transportType: 'http',
        url: 'https://mcp.notion.com/mcp',
        headers: {},
        auth: McpAuthMode.OAuth,
        toolFilter: { include: ['notion-search', 'notion-fetch'] },
        isBuiltIn: true,
        registryId: 'notion',
      },
    });
  });
});

describe('connector presentation', () => {
  test('summarizes the endpoint without exposing template placeholders', () => {
    expect(getRegistryEntryEndpointSummary(convertOne(tencentDocs))).toBe('docs.qq.com');
    expect(getRegistryEntryEndpointSummary(convertOne(baiduMaps))).toBe('mcp.map.baidu.com');
    expect(getRegistryEntryEndpointSummary(convertOne(stdioEntry))).toBe('npx tavily-mcp');
    const entry = convertOne(tencentDocs);
    expect(getRegistryEntryEndpointSummary(entry, 'https://user:secret@docs.example:8443/path?key=value')).toBe('docs.example:8443');
    expect(getRegistryEntryEndpointSummary(entry, 'invalid/secret')).toBe('');
  });

  test('counts required credentials across env keys and connector fields', () => {
    expect(getRegistryEntryRequiredKeyCount(convertOne(tencentDocs))).toBe(1);
    expect(getRegistryEntryRequiredKeyCount(convertOne(notion))).toBe(0);
    expect(getRegistryEntryRequiredKeyCount(convertOne(stdioEntry))).toBe(1);
  });

  test('picks examples in the UI language, falling back to the other', () => {
    expect(getRegistryEntryExamples(convertOne(tencentDocs), 'zh')).toEqual(['把这周的会议纪要整理成一篇腾讯文档']);
    expect(getRegistryEntryExamples(convertOne(notion), 'zh')).toEqual(['Find my notes about the launch plan']);
    expect(getRegistryEntryExamples(convertOne(stdioEntry), 'en')).toEqual([]);
  });
});
