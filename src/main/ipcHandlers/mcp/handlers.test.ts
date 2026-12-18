import { EventEmitter } from 'events';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { AsterMail } from '../../../shared/asterMail/constants';
import { DshMcpTransport } from '../../../shared/dshEngine/hostConstants';
import { APPLE_MCP_COMMAND, AppleApp } from '../../../shared/mcp/appleApps';
import { McpAuthMode, McpOAuthState } from '../../../shared/mcp/auth';
import { McpIpcChannel, McpManagedProvider, McpMarketplaceSource } from '../../../shared/mcp/constants';
import type { McpToolDiscoveryRequest } from '../../../shared/mcp/toolDiscovery';
import {
  DEFAULT_MCP_OAUTH_CLIENT_ID,
  type McpOAuthFetch,
  McpOAuthManager,
} from '../../mcp/mcpOAuthManager';
import type { McpServerFormData, McpServerRecord } from '../../mcp/mcpStore';
import * as toolDiscovery from '../../mcp/mcpToolDiscovery';
import { authorizeQichachaBundle } from '../../mcp/qichachaAuthWindow';

const registeredHandlers = new Map<string, (...args: unknown[]) => unknown>();
const openExternalMock = vi.fn(async (_url: string) => undefined);
const desktopState = vi.hoisted(() => ({ isPackaged: false }));

vi.mock('../../mcp/qichachaAuthWindow', () => ({ authorizeQichachaBundle: vi.fn() }));
vi.mock('@desktop', () => ({
  app: {
    getVersion: () => '1.0.0',
    getAppPath: () => process.cwd(),
    get isPackaged() {
      return desktopState.isPackaged;
    },
  },
  ipcMain: {
    handle: (channel: string, handler: (...args: unknown[]) => unknown) => {
      registeredHandlers.set(channel, handler);
    },
  },
  session: {
    defaultSession: {
      fetch: (...args: Parameters<typeof fetch>) => fetch(...args),
    },
  },
  shell: {
    openExternal: (url: string) => openExternalMock(url),
  },
}));

import { createSerializedMcpConfigSync, registerMcpHandlers } from './handlers';

describe('createSerializedMcpConfigSync', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('serializes overlapping toggle calls in strict FIFO order without stale races', async () => {
    const order: string[] = [];
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    const syncDshConfig = vi.fn(async ({ reason }: { reason: string }) => {
      order.push(`start:${reason}`);
      if (reason === 'toggle-off') {
        await firstGate;
      }
      order.push(`end:${reason}`);
      return { success: true, changed: true };
    });

    const syncMcpConfig = createSerializedMcpConfigSync(syncDshConfig, 5_000);
    const first = syncMcpConfig('toggle-off');
    const second = syncMcpConfig('toggle-on');

    await Promise.resolve();
    expect(order).toEqual(['start:toggle-off']);

    releaseFirst();
    await Promise.all([first, second]);

    expect(order).toEqual([
      'start:toggle-off',
      'end:toggle-off',
      'start:toggle-on',
      'end:toggle-on',
    ]);
  });

  test('swallows and logs sync errors without unhandled rejections and stays bounded on slow syncs', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    let releaseSlow!: () => void;
    const slowGate = new Promise<void>((resolve) => {
      releaseSlow = resolve;
    });

    const syncDshConfig = vi.fn(async ({ reason }: { reason: string }) => {
      if (reason === 'throws') throw new Error('boom');
      if (reason === 'fails') return { success: false, changed: false };
      if (reason === 'slow') {
        await slowGate;
        return { success: true, changed: true };
      }
      return { success: true, changed: true };
    });

    const syncMcpConfig = createSerializedMcpConfigSync(syncDshConfig, 25);
    await expect(syncMcpConfig('throws')).resolves.toBeUndefined();
    await expect(syncMcpConfig('fails')).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledTimes(1);

    const started = Date.now();
    await expect(syncMcpConfig('slow')).resolves.toBeUndefined();
    expect(Date.now() - started).toBeLessThan(500);

    // Cleanly settle background slow promise.
    releaseSlow();
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
});

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    get: (k: string) => map.get(k) ?? null,
    set: (k: string, v: string) => {
      map.set(k, v);
    },
    delete: (k: string) => {
      map.delete(k);
    },
  };
}

function makeOAuthServer(overrides: Partial<McpServerRecord> = {}): McpServerRecord {
  return {
    id: 'srv-uuid-oauth-1',
    name: 'Linear',
    description: 'Linear MCP',
    enabled: true,
    transportType: 'http',
    url: 'https://mcp.linear.example/mcp',
    auth: McpAuthMode.OAuth,
    isBuiltIn: false,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

describe('registerMcpHandlers Apple connector IPC', () => {
  beforeEach(() => {
    registeredHandlers.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test.each(Object.values(AppleApp))('deduplicates concurrent creation and retries for %s', async app => {
    const servers: McpServerRecord[] = [];
    const createServer = vi.fn((data: McpServerFormData) => {
      const server = makeOAuthServer({ ...data, id: app, url: undefined, auth: undefined });
      servers.push(server);
      return server;
    });
    const ensureLaunchResolution = vi.fn();
    const syncDshConfig = vi.fn(async () => ({ success: true, changed: true }));
    const store = { listServers: () => servers, createServer };
    registerMcpHandlers({
      getMcpRuntime: () => ({
        getStore: () => store,
        getDisplayServers: () => servers,
        ensureLaunchResolution,
      }) as never,
      syncDshConfig,
      getMcpOAuthManager: () => null,
    });
    const data: McpServerFormData = {
      name: app,
      description: '',
      transportType: DshMcpTransport.Stdio,
      command: APPLE_MCP_COMMAND,
      args: [app],
      registryId: app,
      isBuiltIn: true,
    };
    const create = registeredHandlers.get(McpIpcChannel.Create)!;

    const concurrentResults = await Promise.all([create({}, data), create({}, data)]);
    const retryResult = await create({}, data);

    for (const result of [...concurrentResults, retryResult]) {
      expect(result).toMatchObject({ success: true, servers: [{ registryId: app }] });
    }
    expect(servers).toHaveLength(1);
    expect(createServer).toHaveBeenCalledOnce();
    expect(ensureLaunchResolution).toHaveBeenCalledExactlyOnceWith(app, 'mcp-server-created');
    expect(syncDshConfig).toHaveBeenCalledExactlyOnceWith({ reason: 'mcp-server-created' });
  });
});

describe('registerMcpHandlers OAuth IPC', () => {
  beforeEach(() => {
    registeredHandlers.clear();
    openExternalMock.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test.each([
    { scenario: 'matching endpoint', changes: {}, useOAuth: true },
    { scenario: 'unsaved connector', changes: { serverId: undefined }, useOAuth: false },
    { scenario: 'edited URL path', changes: { url: 'https://mcp.linear.example/other' }, useOAuth: false },
    { scenario: 'edited URL query', changes: { url: 'https://mcp.linear.example/mcp?team=2' }, useOAuth: false },
    { scenario: 'edited transport', changes: { transportType: DshMcpTransport.Sse }, useOAuth: false },
    { scenario: 'managed mail', changes: {}, registryId: AsterMail.RegistryId, useOAuth: false },
  ])('ListTools scopes saved OAuth to its endpoint for $scenario', async ({ changes, registryId, useOAuth }) => {
    const saved = makeOAuthServer({ registryId });
    const oauth = new McpOAuthManager({ storage: createMemoryStorage() });
    const resolveHeaders = vi.spyOn(oauth, 'resolveAuthorizationHeaders').mockResolvedValue({ Authorization: 'Bearer saved' });
    const discover = vi.spyOn(toolDiscovery, 'discoverMcpTools').mockResolvedValue([]);
    registerMcpHandlers({
      getMcpRuntime: () => ({
        getStore: () => ({ getServer: () => saved }),
        resolveToolDiscoveryLaunch: async (request: McpToolDiscoveryRequest) => ({ ...request }),
      }) as never,
      syncDshConfig: vi.fn(),
      getMcpOAuthManager: () => oauth,
    });
    const headers = { authorization: 'form', 'X-Client': 'picker' };
    const result = await registeredHandlers.get(McpIpcChannel.ListTools)!({}, {
      serverId: saved.id, name: saved.name, url: saved.url, transportType: saved.transportType, headers, ...changes,
    });

    expect(result).toMatchObject({ success: true, tools: [] });
    expect(resolveHeaders).toHaveBeenCalledTimes(useOAuth ? 1 : 0);
    expect(discover.mock.calls[0][0].headers).toEqual(useOAuth
      ? { Authorization: 'Bearer saved', 'X-Client': 'picker' }
      : headers);
  });

  function startQichachaLogin() {
    const oauth = new McpOAuthManager({
      storage: createMemoryStorage(),
    });
    const servers: McpServerRecord[] = [];
    const store = {
      listServers: () => servers,
      transaction: (save: () => void) => save(),
      createServer: (data: McpServerFormData) => {
        const server = makeOAuthServer({ ...data, id: data.name });
        servers.push(server);
        return server;
      },
    };
    const syncDshConfig = vi.fn(async () => ({ success: true, changed: true }));
    registerMcpHandlers({
      getMcpRuntime: () => ({ getStore: () => store, getDisplayServers: () => servers }) as never,
      syncDshConfig,
      getMcpOAuthManager: () => oauth,
    });
    const sender = new EventEmitter();
    const result = registeredHandlers.get(McpIpcChannel.ConnectQichacha)!({ sender });
    return { oauth, servers, result, syncDshConfig };
  }

  test.each([true, false])('one active Qichacha login waits for runtime sync, sync=%s', async syncSucceeds => {
    let finishLogin!: () => void;
    vi.mocked(authorizeQichachaBundle).mockReturnValueOnce(new Promise(resolve => { finishLogin = resolve; }));
    const { result, syncDshConfig } = startQichachaLogin();
    syncDshConfig.mockResolvedValue({ success: syncSucceeds, changed: true });
    const duplicate = await registeredHandlers.get(McpIpcChannel.ConnectQichacha)!({ sender: new EventEmitter() });
    expect(duplicate).toMatchObject({ success: false });
    expect(syncDshConfig).not.toHaveBeenCalled();
    finishLogin();
    expect(await result).toMatchObject({ success: syncSucceeds });
    expect(syncDshConfig).toHaveBeenCalledOnce();
    expect(openExternalMock).not.toHaveBeenCalled();
  });

  test('cancelling Qichacha leaves no partial configuration', async () => {
    vi.mocked(authorizeQichachaBundle).mockImplementationOnce(async (_parent, _store, _oauth, signal) =>
      new Promise<void>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true })));
    const { servers, result, syncDshConfig } = startQichachaLogin();
    expect(registeredHandlers.get(McpIpcChannel.OAuthCancel)!({}, McpManagedProvider.Qichacha)).toBe(true);
    expect(await result).toMatchObject({ success: false });
    expect(servers).toHaveLength(0);
    expect(syncDshConfig).not.toHaveBeenCalled();
    expect(openExternalMock).not.toHaveBeenCalled();
  });

  test('OAuthLogin runs DCR + PKCE loopback callback and awaits syncDshConfig before resolving', async () => {
    let clock = 1_000_000;
    let dcrCalled = false;
    const fetcher = vi.fn<McpOAuthFetch>(async (url, init) => {
      if (url === 'https://mcp.linear.example/.well-known/oauth-protected-resource/mcp') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            resource: 'https://mcp.linear.example/mcp',
            authorization_servers: ['https://auth.linear.example/v1'],
          }),
          text: async () => '',
        };
      }
      if (url === 'https://auth.linear.example/.well-known/oauth-authorization-server/v1') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            authorization_endpoint: 'https://auth.linear.example/v1/authorize',
            token_endpoint: 'https://auth.linear.example/v1/token',
            registration_endpoint: 'https://auth.linear.example/v1/register',
          }),
          text: async () => '',
        };
      }
      if (url === 'https://auth.linear.example/v1/register' && init?.method === 'POST') {
        dcrCalled = true;
        return {
          ok: true,
          status: 201,
          json: async () => ({
            client_id: 'dcr-linear-id',
            client_secret: 'dcr-linear-secret',
          }),
          text: async () => '',
        };
      }
      if (url === 'https://auth.linear.example/v1/token' && init?.method === 'POST') {
        const params = new URLSearchParams(init.body ?? '');
        expect(params.get('client_id')).toBe('dcr-linear-id');
        expect(params.get('client_secret')).toBe('dcr-linear-secret');
        expect(params.get('resource')).toBe('https://mcp.linear.example/mcp');
        return {
          ok: true,
          status: 200,
          json: async () => ({
            access_token: 'access-linear-1',
            refresh_token: 'refresh-linear-1',
            token_type: 'Bearer',
            expires_in: 3600,
          }),
          text: async () => '',
        };
      }
      return { ok: false, status: 404, json: async () => ({}), text: async () => 'not found' };
    });

    const serverRecord = makeOAuthServer();
    const oauthManager = new McpOAuthManager({
      storage: createMemoryStorage(),
      fetcher,
      now: () => clock,
    });

    // Simulate browser completing redirect back to the loopback listener.
    openExternalMock.mockImplementation(async (authUrl: string) => {
      const parsed = new URL(authUrl);
      const redirectUri = parsed.searchParams.get('redirect_uri')!;
      const state = parsed.searchParams.get('state')!;
      expect(parsed.searchParams.get('client_id')).toBe('dcr-linear-id');
      expect(parsed.searchParams.get('resource')).toBe('https://mcp.linear.example/mcp');
      const callbackUrl = `${redirectUri}?code=test-auth-code&state=${encodeURIComponent(state)}`;
      await new Promise<void>((resolve, reject) => {
        http.get(callbackUrl, (res) => {
          res.resume();
          res.on('end', () => resolve());
        }).on('error', reject);
      });
    });

    let resolveSync!: () => void;
    let syncCompleted = false;
    const syncDshConfig = vi.fn(
      () => new Promise<{ success: boolean; changed: boolean }>((resolve) => {
        resolveSync = () => {
          syncCompleted = true;
          resolve({ success: true, changed: true });
        };
      }),
    );

    registerMcpHandlers({
      getMcpRuntime: () => ({
        getStore: () => ({
          getServer: (id: string) => (id === serverRecord.id ? serverRecord : null),
          listServers: () => [serverRecord],
        }),
      }) as never,
      syncDshConfig,
      getMcpOAuthManager: () => oauthManager,
    });

    const loginHandler = registeredHandlers.get(McpIpcChannel.OAuthLogin)!;
    let loginResolved = false;
    const loginPromise = (loginHandler({}, serverRecord.id) as Promise<unknown>).then((res) => {
      loginResolved = true;
      return res;
    });

    // Wait until syncDshConfig has been called.
    await vi.waitFor(() => {
      expect(syncDshConfig).toHaveBeenCalledWith({ reason: 'mcp-oauth-authorized' });
    });

    // Login IPC must NOT resolve before syncDshConfig completes!
    expect(dcrCalled).toBe(true);
    expect(syncCompleted).toBe(false);
    expect(loginResolved).toBe(false);

    resolveSync();
    const loginResult = await loginPromise;
    expect(syncCompleted).toBe(true);
    expect(loginResult).toEqual({ success: true, state: McpOAuthState.Authorized });
    expect(oauthManager.getToken(serverRecord.id)?.accessToken).toBe('access-linear-1');
    clock += 1;
  });

  test('OAuthLogin falls back to aster-desktop when registrationEndpoint is absent', async () => {
    const fetcher = vi.fn<McpOAuthFetch>(async (url, init) => {
      if (url === 'https://mcp.nodcr.example/.well-known/oauth-authorization-server') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            authorization_endpoint: 'https://mcp.nodcr.example/authorize',
            token_endpoint: 'https://mcp.nodcr.example/token',
          }),
          text: async () => '',
        };
      }
      if (url === 'https://mcp.nodcr.example/token' && init?.method === 'POST') {
        const params = new URLSearchParams(init.body ?? '');
        expect(params.get('client_id')).toBe(DEFAULT_MCP_OAUTH_CLIENT_ID);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            access_token: 'tok-static-client',
            token_type: 'Bearer',
            expires_in: 600,
          }),
          text: async () => '',
        };
      }
      return { ok: false, status: 404, json: async () => ({}), text: async () => 'not found' };
    });

    const serverRecord = makeOAuthServer({
      id: 'srv-nodcr',
      url: 'https://mcp.nodcr.example/mcp',
    });
    const oauthManager = new McpOAuthManager({
      storage: createMemoryStorage(),
      fetcher,
    });

    openExternalMock.mockImplementation(async (authUrl: string) => {
      const parsed = new URL(authUrl);
      expect(parsed.searchParams.get('client_id')).toBe(DEFAULT_MCP_OAUTH_CLIENT_ID);
      const callbackUrl = `${parsed.searchParams.get('redirect_uri')}?code=c1&state=${encodeURIComponent(parsed.searchParams.get('state')!)}`;
      await new Promise<void>((resolve, reject) => {
        http.get(callbackUrl, (res) => {
          res.resume();
          res.on('end', () => resolve());
        }).on('error', reject);
      });
    });

    registerMcpHandlers({
      getMcpRuntime: () => ({
        getStore: () => ({
          getServer: (id: string) => (id === serverRecord.id ? serverRecord : null),
          listServers: () => [serverRecord],
        }),
      }) as never,
      syncDshConfig: vi.fn(async () => ({ success: true, changed: true })),
      getMcpOAuthManager: () => oauthManager,
    });

    const loginHandler = registeredHandlers.get(McpIpcChannel.OAuthLogin)!;
    const res = await loginHandler({}, serverRecord.id);
    expect(res).toEqual({ success: true, state: McpOAuthState.Authorized });
  });

  test('OAuthLogout deletes token and awaits syncDshConfig before resolving', async () => {
    const serverRecord = makeOAuthServer();
    const oauthManager = new McpOAuthManager({ storage: createMemoryStorage() });
    oauthManager.saveToken({
      serverId: serverRecord.id,
      accessToken: 'tok-to-revoke',
      tokenType: 'Bearer',
      updatedAt: 100,
    });

    let resolveSync!: () => void;
    const syncDshConfig = vi.fn(
      () => new Promise<{ success: boolean; changed: boolean }>((resolve) => {
        resolveSync = () => resolve({ success: true, changed: true });
      }),
    );

    registerMcpHandlers({
      getMcpRuntime: () => ({
        getStore: () => ({
          getServer: (id: string) => (id === serverRecord.id ? serverRecord : null),
          listServers: () => [serverRecord],
        }),
      }) as never,
      syncDshConfig,
      getMcpOAuthManager: () => oauthManager,
    });

    const logoutHandler = registeredHandlers.get(McpIpcChannel.OAuthLogout)!;
    let logoutResolved = false;
    const logoutPromise = (logoutHandler({}, serverRecord.id) as Promise<unknown>).then((res) => {
      logoutResolved = true;
      return res;
    });

    await vi.waitFor(() => {
      expect(syncDshConfig).toHaveBeenCalledWith({ reason: 'mcp-oauth-logout' });
    });
    expect(oauthManager.getToken(serverRecord.id)).toBeNull();
    expect(logoutResolved).toBe(false);

    resolveSync();
    expect(await logoutPromise).toEqual({
      success: true,
      state: McpOAuthState.RequiresAuthorization,
    });
  });

  test('OAuthStatus checks token expiry, auto-refreshes expiring refreshable tokens, and flags expired/failed ones', async () => {
    const clock = 5_000_000;
    const fetcher = vi.fn<McpOAuthFetch>(async (url, init) => {
      if (url === 'https://auth.good.example/token' && init?.body?.includes('grant_type=refresh_token')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            access_token: 'refreshed-tok',
            refresh_token: 'ref-2',
            token_type: 'Bearer',
            expires_in: 3600,
          }),
          text: async () => '',
        };
      }
      return { ok: false, status: 400, json: async () => ({ error: 'invalid_grant' }), text: async () => 'bad' };
    });

    const srvValid = makeOAuthServer({ id: 'srv-valid', name: 'Valid' });
    const srvExpiredNoRefresh = makeOAuthServer({ id: 'srv-expired-noref', name: 'ExpiredNoRef' });
    const srvExpiringRefreshOk = makeOAuthServer({ id: 'srv-refresh-ok', name: 'RefreshOk' });
    const srvExpiredRefreshFail = makeOAuthServer({ id: 'srv-refresh-fail', name: 'RefreshFail' });
    const srvDisabled = makeOAuthServer({ id: 'srv-disabled', name: 'Disabled', enabled: false });

    const oauthManager = new McpOAuthManager({
      storage: createMemoryStorage(),
      fetcher,
      now: () => clock,
    });
    oauthManager.saveToken({
      serverId: srvValid.id,
      accessToken: 'tok-valid',
      tokenType: 'Bearer',
      expiresAtMs: clock + 3_600_000,
      updatedAt: clock - 1000,
    });
    oauthManager.saveToken({
      serverId: srvExpiredNoRefresh.id,
      accessToken: 'tok-dead',
      tokenType: 'Bearer',
      expiresAtMs: clock - 10_000,
      updatedAt: clock - 20_000,
    });
    oauthManager.saveToken({
      serverId: srvExpiringRefreshOk.id,
      accessToken: 'tok-expiring',
      refreshToken: 'ref-1',
      tokenType: 'Bearer',
      tokenEndpoint: 'https://auth.good.example/token',
      expiresAtMs: clock + 10_000, // inside 60s leeway -> triggers refresh
      updatedAt: clock - 50_000,
    });
    oauthManager.saveToken({
      serverId: srvExpiredRefreshFail.id,
      accessToken: 'tok-badref',
      refreshToken: 'ref-revoked',
      tokenType: 'Bearer',
      tokenEndpoint: 'https://auth.bad.example/token',
      expiresAtMs: clock - 5_000,
      updatedAt: clock - 50_000,
    });

    const syncDshConfig = vi.fn(async () => ({ success: true, changed: true }));
    registerMcpHandlers({
      getMcpRuntime: () => ({
        getStore: () => ({
          listServers: () => [
            srvValid,
            srvExpiredNoRefresh,
            srvExpiringRefreshOk,
            srvExpiredRefreshFail,
            srvDisabled,
          ],
        }),
      }) as never,
      syncDshConfig,
      getMcpOAuthManager: () => oauthManager,
    });

    const statusHandler = registeredHandlers.get(McpIpcChannel.OAuthStatus)!;
    const result = await statusHandler({});
    expect(result).toEqual({
      success: true,
      states: {
        [srvValid.id]: McpOAuthState.Authorized,
        [srvExpiredNoRefresh.id]: McpOAuthState.RequiresAuthorization,
        [srvExpiringRefreshOk.id]: McpOAuthState.Authorized,
        [srvExpiredRefreshFail.id]: McpOAuthState.RequiresAuthorization,
        [srvDisabled.id]: McpOAuthState.Unknown,
      },
    });
    expect(oauthManager.getToken(srvExpiringRefreshOk.id)?.accessToken).toBe('refreshed-tok');
    expect(syncDshConfig).toHaveBeenCalledWith({ reason: 'mcp-oauth-refreshed' });
  });
});

describe('registerMcpHandlers FetchMarketplace IPC', () => {
  const bundled = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'resources/marketplace/connectors.json'), 'utf8'));

  beforeEach(() => {
    registeredHandlers.clear();
    desktopState.isPackaged = false;
    vi.stubEnv('ASTER_MCP_MARKETPLACE_FILE', undefined);
    registerMcpHandlers({
      getMcpRuntime: () => ({}) as never,
      syncDshConfig: vi.fn(async () => ({ success: true, changed: false })),
      getMcpOAuthManager: () => null,
    });
  });

  afterEach(() => {
    desktopState.isPackaged = false;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  test('reads the bundled Aster catalog without a remote marketplace', async () => {
    const fetchHandler = registeredHandlers.get(McpIpcChannel.FetchMarketplace)!;
    expect(await fetchHandler({})).toEqual({
      success: true,
      data: bundled,
      source: McpMarketplaceSource.Bundled,
    });
  });

  test(
    'uses ASTER_MCP_MARKETPLACE_FILE only in development', async () => {
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aster-mcp-market-'));
      const catalogPath = path.join(tempDir, 'catalog.json');
      const localPayload = { servers: [{ id: 'local-only' }], categories: [{ id: 'all' }] };
      try {
        fs.writeFileSync(catalogPath, JSON.stringify(localPayload), 'utf8');
        vi.stubEnv('ASTER_MCP_MARKETPLACE_FILE', catalogPath);
        const fetchHandler = registeredHandlers.get(McpIpcChannel.FetchMarketplace)!;
        expect(await fetchHandler({})).toEqual({
          success: true,
          data: localPayload,
          source: McpMarketplaceSource.LocalFile,
        });
        desktopState.isPackaged = true;
        expect(await fetchHandler({})).toEqual({
          success: true,
          data: bundled,
          source: McpMarketplaceSource.Bundled,
        });
      } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    },
  );
});
