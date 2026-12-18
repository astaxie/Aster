import path from 'node:path';

import { afterEach, expect, test, vi } from 'vitest';

import { DshMcpTransport } from '../../shared/dshEngine/hostConstants';
import { APPLE_MCP_COMMAND, AppleApp } from '../../shared/mcp/appleApps';
import { buildDshMcpServerSpecs } from '../libs/dsh/dshProviderSync';
import { McpRuntime } from './mcpRuntime';
import type { McpServerRecord, McpStore } from './mcpStore';

vi.mock('@desktop', () => ({
  app: { getAppPath: () => process.cwd(), getName: () => 'Aster', isPackaged: false },
  BrowserWindow: { getAllWindows: () => [] },
}));

const originalPlatform = process.platform;
function setPlatform(platform: NodeJS.Platform) {
  Object.defineProperty(process, 'platform', { value: platform });
}
afterEach(() => {
  setPlatform(originalPlatform);
  vi.restoreAllMocks();
});

function setup(app: AppleApp) {
  const server: McpServerRecord = {
    id: 'stored-id', name: 'My inbox', description: '', enabled: true,
    registryId: app, transportType: DshMcpTransport.Stdio, isBuiltIn: true,
    command: APPLE_MCP_COMMAND, args: ['arbitrary command'], env: { NODE_OPTIONS: '--inspect' },
    createdAt: 1, updatedAt: 1,
  };
  const runtime = new McpRuntime({ getStore: vi.fn(),
    syncOpenClawConfig: async () => ({ success: true, changed: true }) });
  vi.spyOn(runtime, 'getStore').mockReturnValue({
    getEnabledServers: () => [server], getServer: () => server,
  } as unknown as McpStore);
  return { server, runtime };
}

test.each(Object.values(AppleApp))('resolves %s to the bundled server for the main Bot', async app => {
  setPlatform('darwin');
  const { server, runtime } = setup(app);
  const [launch] = await runtime.refreshResolvedServersCache();
  expect(launch).toMatchObject({
    id: server.id, name: app, command: process.execPath,
    args: [path.join(process.cwd(), 'dist-desktop', 'appleAppsServer.js'), app, 'zh'],
    mainAgentOnly: true, requestTimeoutMs: 60_000,
  });
  expect(launch.env).toBeUndefined();
  const discovery = await runtime.resolveToolDiscoveryLaunch({ serverId: server.id, name: server.name,
    transportType: DshMcpTransport.Stdio, command: APPLE_MCP_COMMAND });
  expect(discovery).toEqual(launch);
  const { servers } = await buildDshMcpServerSpecs([{ ...launch, id: server.id, enabled: true }]);
  expect(servers[0]).toMatchObject({ name: app, mainAgentOnly: true, toolCallTimeoutMs: 60_000 });
});

test.each(['linux', 'win32'] as const)('omits local Apple connectors on %s', async platform => {
  setPlatform(platform);
  const { runtime } = setup(AppleApp.Mail);
  expect(await runtime.refreshResolvedServersCache()).toEqual([]);
});

test('skips modified connector definitions and reserved commands without a registry binding', async () => {
  setPlatform('darwin');
  const { server, runtime } = setup(AppleApp.Mail);
  server.command = 'arbitrary-executable';
  expect(await runtime.refreshResolvedServersCache()).toEqual([]);
  server.command = APPLE_MCP_COMMAND;
  server.registryId = undefined;
  expect(await runtime.refreshResolvedServersCache()).toEqual([]);
});
