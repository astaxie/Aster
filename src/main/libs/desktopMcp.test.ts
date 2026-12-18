import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { registerDesktopMcp } from '../../../dsh-bundles/aster-host/plugins/desktop-mcp.mjs';
import { BrowserCredentialLoginTool } from '../../shared/browserCredentials/constants';
import { AgentBrowserMcpServerName } from '../../shared/browserWebAccess/constants';
import { DshMcpTransport } from '../../shared/dshEngine/hostConstants';
import { OFFICE_EDITORS } from '../../shared/office/editors';
import { BrowserScreenshotTool } from './browserMcpTools';
import { type AsterMcpServerRecord, buildDshMcpServerSpecs } from './dsh/dshProviderSync';
import { type BrowserToolRequest, McpBridgeServer } from './mcpBridgeServer';

interface LocalTool {
  name: string;
  rawName: string;
  call: (args: Record<string, unknown>) => Promise<unknown>;
}
const asTool = (_context: unknown, tool: LocalTool) => tool;

const binding = 'first:in-app';
const secret = 'persistent-bridge-secret';
const pagesTool = 'list_pages';
const post = (server: AsterMcpServerRecord, body: object, headers = server.headers) => fetch(server.url!, {
  method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', ...body }),
});

describe('built-in MCP servers on the desktop bridge', () => {
  let bridge: McpBridgeServer;
  const clients: Client[] = [];
  const records = () => bridge.desktopMcp.servers(OFFICE_EDITORS, binding);
  const browser = vi.fn(async (request: BrowserToolRequest) => ({
    content: [{ type: 'text', text: request.tool }],
    structuredContent: { imageBase64: 'AQID', format: 'jpeg' },
  }));
  beforeEach(async () => {
    bridge = new McpBridgeServer(secret);
    await bridge.start();
    browser.mockClear();
    bridge.onBrowserTool(browser);
    for (const editor of OFFICE_EDITORS) {
      bridge.onEditorTool(editor.id, editor.editorName, async request => ({
        content: [{ type: 'text', text: editor.id + '/' + request.tool }],
      }));
    }
  });
  afterEach(async () => {
    await Promise.all(clients.splice(0).map(client => client.close()));
    await bridge.stop();
  });

  async function connect(server: { url?: string; headers?: Record<string, string> }) {
    const client = new Client({ name: 'desktop-test', version: '1' });
    clients.push(client);
    await client.connect(new StreamableHTTPClientTransport(new URL(server.url!), {
      requestInit: { headers: server.headers },
    }));
    return client;
  }

  test('registers local tools without requests and dispatches only on use', async () => {
    const { servers } = await buildDshMcpServerSpecs(records(), null);
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const definitions = new Map<string, LocalTool>();
    const context = { get: () => ({ register: (tool: LocalTool) => {
      definitions.set(tool.name, tool);
      return () => definitions.delete(tool.name);
    } }) };
    const mounted = servers.map(server => registerDesktopMcp(context, server.name, server, asTool));
    try {
      expect(fetchSpy).not.toHaveBeenCalled();
      const tool = definitions.get('mcp__aster-browser__' + pagesTool)!;
      expect(await tool.call({})).toMatchObject({ content: [{ text: pagesTool }] });
      expect(browser).toHaveBeenCalledOnce();
      for (const { id, agent } of OFFICE_EDITORS) {
        const first = agent.tools[0].name;
        const entry = definitions.get('mcp__' + agent.serverName + '__' + first)!;
        expect(await entry.call({})).toMatchObject({ content: [{ text: id + '/' + first }] });
      }
      bridge.desktopMcp.clear();
      await expect(tool.call({})).rejects.toThrow('403');
    } finally {
      fetchSpy.mockRestore();
      for (const dispose of mounted) dispose();
    }
    expect(definitions.size).toBe(0);
  });

  test('unmount aborts an active request and registration failure rolls back previous tools', async () => {
    const pending = Promise.withResolvers<void>();
    const cancelled = Promise.withResolvers<void>();
    bridge.onBrowserTool(request => {
      request.signal!.addEventListener('abort', () => cancelled.resolve(), { once: true });
      pending.resolve();
      return new Promise(() => {});
    });
    const [server] = records();
    const remove = vi.fn();
    const register = vi.fn((_tool: LocalTool) => remove);
    const context = { get: () => ({ register }) };
    const dispose = registerDesktopMcp(context, server.name, server, asTool);
    const tool = register.mock.calls.find(([item]) => item.rawName === pagesTool)![0];
    const run = tool.call({});
    await pending.promise;
    dispose();
    await expect(run).rejects.toThrow();
    await cancelled.promise;
    remove.mockClear();
    register.mockReturnValueOnce(remove).mockImplementationOnce(() => { throw new Error('collision'); });
    expect(() => registerDesktopMcp(context, server.name, server, asTool)).toThrow('collision');
    expect(remove).toHaveBeenCalledOnce();
    const remote = { ...server, url: 'https://example.org/desktop-mcp/aster-browser' };
    expect(() => registerDesktopMcp(context, server.name, remote, asTool)).toThrow('Invalid Aster desktop endpoint');
  });

  test('DSH discovers and calls each Office editor via its original namespace', async () => {
    const { servers } = await buildDshMcpServerSpecs(records(), null);
    expect(servers).toHaveLength(OFFICE_EDITORS.length + 1);
    for (const { id, agent } of OFFICE_EDITORS) {
      const server = servers.find(item => item.name === agent.serverName)!;
      expect(server.transport).toBe(DshMcpTransport.StreamableHttp);
      const client = await connect(server);
      expect((await client.listTools()).tools).toEqual(agent.tools);
      const name = agent.tools[0].name;
      expect((await client.callTool({ name })).content).toEqual([{ type: 'text', text: id + '/' + name }]);
      expect((await client.callTool({ name: pagesTool })).isError).toBe(true);
    }
  });

  test('browser login remains isolated and screenshots retain both image and file output', async () => {
    const client = await connect(records().find(record => record.name === AgentBrowserMcpServerName)!);
    expect((await client.listTools()).tools.map(tool => tool.name)).not.toContain(BrowserCredentialLoginTool.Name);
    expect((await client.callTool({ name: BrowserCredentialLoginTool.Name })).isError).toBe(true);
    expect(browser).not.toHaveBeenCalled();
    expect((await client.callTool({ name: BrowserScreenshotTool })).content).toEqual([
      { type: 'image', data: 'AQID', mimeType: 'image/jpeg' },
    ]);
    expect(browser).toHaveBeenCalledWith(expect.objectContaining({ desktopBinding: binding }));
    const folder = await mkdtemp(path.join(tmpdir(), 'desktop-shot-'));
    try {
      const filePath = path.join(folder, 'shot');
      await client.callTool({ name: BrowserScreenshotTool, arguments: { filePath } });
      expect(await readFile(filePath + '.jpeg')).toEqual(Buffer.from([1, 2, 3]));
    } finally {
      await rm(folder, { recursive: true });
    }
  });

  test('scopes tokens to one route and binding, revoking old browser calls on account changes', async () => {
    const [old, editor] = records();
    expect(records()).toEqual([old, editor, ...records().slice(2)]);
    expect(JSON.stringify(records())).not.toContain(secret);
    const request = { id: 5, method: 'tools/call', params: { name: pagesTool } };
    expect((await post(old, request, editor.headers)).status).toBe(403);
    expect((await post(old, request, { ...old.headers, origin: 'https://example.org' })).status).toBe(403);
    const [current, sameEditor] = bridge.desktopMcp.servers(OFFICE_EDITORS, 'second:external');
    expect(sameEditor).toEqual(editor);
    expect((await post(old, request)).status).toBe(403);
    expect(browser).not.toHaveBeenCalled();
    expect((await post(current, request)).status).toBe(200);
    expect(browser).toHaveBeenCalledWith(expect.objectContaining({ desktopBinding: 'second:external' }));
  });

  test('cancellation targets the right endpoint and permits subsequent requests', async () => {
    const started = Promise.withResolvers<AbortSignal>();
    bridge.onBrowserTool(request => {
      started.resolve(request.signal!);
      return new Promise(() => {});
    });
    const [server, editor] = records();
    const call = post(server, { id: 1, method: 'tools/call', params: { name: pagesTool } });
    const signal = await started.promise;
    const cancel = { method: 'notifications/cancelled', params: { requestId: 1 } };
    expect((await post(editor, cancel)).status).toBe(202);
    expect(signal.aborted).toBe(false);
    expect((await post(server, cancel)).status).toBe(202);
    expect(signal.aborted).toBe(true);
    expect(await (await call).json()).toMatchObject({ result: { isError: true } });
    expect(await (await post(server, { id: 1, method: 'ping' })).json()).toMatchObject({ result: {} });
  });
});
