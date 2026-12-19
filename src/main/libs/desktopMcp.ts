import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

import { BrowserCredentialLoginTool, BrowserCredentialTimeout } from '../../shared/browserCredentials/constants';
import { AgentBrowserMcpServerName } from '../../shared/browserWebAccess/constants';
import { DshMcpTransport } from '../../shared/dshEngine/hostConstants';
import type { OfficeEditorSpec, OfficeToolDefinition } from '../../shared/office/core/officeEditor';
import { browserMcpTools, browserScreenshotResult, BrowserScreenshotTool } from './browserMcpTools';
import type { AsterMcpServerRecord } from './dsh/dshProviderSync';
import type { BrowserToolResponse, EditorToolHandler } from './mcpBridgeServer';

export const DesktopMcpPath = '/desktop-mcp/';
const TokenHeader = 'x-aster-desktop-token';
const BindingHeader = 'x-aster-browser-binding';
const MaxRequestBytes = 16 * 1024 * 1024;
const browserTools = browserMcpTools.filter(tool => tool.name !== BrowserCredentialLoginTool.Name);
const Method = {
  Initialize: 'initialize',
  List: 'tools/list',
  Call: 'tools/call',
  Ping: 'ping',
  Cancel: 'notifications/cancelled',
} as const;

type RequestId = string | number;
interface Endpoint {
  name: string;
  binding?: string;
  token: string;
  tools: readonly OfficeToolDefinition[];
  handler: EditorToolHandler;
  timeout: number;
  pending: Map<RequestId, AbortController>;
}

function errorResult(text: string): BrowserToolResponse {
  return { isError: true, content: [{ type: 'text', text }] };
}

function retire(endpoint: Endpoint) {
  for (const controller of endpoint.pending.values()) controller.abort();
  endpoint.pending.clear();
}

/** The desktop only needs the request/response subset of Streamable HTTP.
 * Each built-in server has its own capability, tool whitelist and cancellation
 * scope. No general-purpose bridge secret is sent to the DSH configuration. */
export class DesktopMcp {
  private readonly endpoints = new Map<string, Endpoint>();

  constructor(
    private readonly getPort: () => number | null,
    private readonly getBrowser: () => EditorToolHandler | null,
    private readonly getEditor: (id: string) => EditorToolHandler | undefined,
  ) {}

  clear() {
    for (const endpoint of this.endpoints.values()) retire(endpoint);
    this.endpoints.clear();
  }

  servers(editors: readonly OfficeEditorSpec[], browserBinding: string): AsterMcpServerRecord[] {
    const port = this.getPort();
    if (!port) return [];
    const records: AsterMcpServerRecord[] = [];
    const active = new Set<string>();
    const register = (
      name: string, tools: readonly OfficeToolDefinition[], handler: EditorToolHandler,
      timeout: number, binding?: string,
    ) => {
      const path = DesktopMcpPath + name;
      active.add(path);
      let endpoint = this.endpoints.get(path);
      if (!endpoint || endpoint.binding !== binding || endpoint.handler !== handler) {
        if (endpoint) retire(endpoint);
        endpoint = { name, binding, token: randomUUID(), tools, handler, timeout, pending: new Map() };
        this.endpoints.set(path, endpoint);
      }
      records.push({
        id: name, name, enabled: true, transportType: DshMcpTransport.StreamableHttp,
        url: 'http://127.0.0.1:' + port + path,
        headers: { [TokenHeader]: endpoint.token, ...(binding ? { [BindingHeader]: binding } : {}) },
        desktopTools: tools,
        requestTimeoutMs: timeout,
      });
    };
    const browser = this.getBrowser();
    if (browser && browserBinding) {
      register(AgentBrowserMcpServerName, browserTools, browser, BrowserCredentialTimeout.McpRequest, browserBinding);
    }
    for (const { id, agent } of editors) {
      const handler = this.getEditor(id);
      if (handler) register(agent.serverName, agent.tools, handler, agent.timeoutMs + 5000);
    }
    for (const [path, endpoint] of this.endpoints) {
      if (active.has(path)) continue;
      retire(endpoint);
      this.endpoints.delete(path);
    }
    return records;
  }

  async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const path = req.url ?? '';
    const endpoint = this.endpoints.get(path);
    if (!endpoint || req.headers.origin || req.headers[TokenHeader] !== endpoint.token
        || req.headers[BindingHeader] !== endpoint.binding) {
      res.writeHead(403).end();
      return;
    }
    if (req.method !== 'POST') {
      res.writeHead(405, { Allow: 'POST' }).end();
      return;
    }
    const chunks: Buffer[] = [];
    let length = 0;
    for await (const chunk of req) {
      length += chunk.length;
      if (length > MaxRequestBytes) {
        res.writeHead(413).end();
        return;
      }
      chunks.push(chunk);
    }
    if (res.destroyed || endpoint !== this.endpoints.get(path)) {
      res.writeHead(403).end();
      return;
    }
    const reply = (id: RequestId | null, payload: object, status = 200) => {
      if (res.destroyed || res.writableEnded) return;
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id, ...payload }));
    };
    let input;
    try {
      const bytes = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks);
      chunks.length = 0;
      input = JSON.parse(bytes.toString('utf8'));
    } catch {
      return reply(null, { error: { code: -32700, message: 'Parse error' } }, 400);
    }
    if (input?.jsonrpc !== '2.0' || typeof input.method !== 'string') {
      return reply(null, { error: { code: -32600, message: 'Invalid request' } }, 400);
    }
    const { id, method, params } = input;
    if (id === undefined && method.startsWith('notifications/')) {
      if (method === Method.Cancel) endpoint.pending.get(params?.requestId)?.abort();
      res.writeHead(202).end();
      return;
    }
    if ((typeof id !== 'string' && typeof id !== 'number') || endpoint.pending.has(id)) {
      return reply(null, { error: { code: -32600, message: 'Invalid request id' } }, 400);
    }
    switch (method) {
      case Method.Initialize:
        return reply(id, { result: {
          protocolVersion: params?.protocolVersion || '2025-03-26',
          capabilities: { tools: {} }, serverInfo: { name: endpoint.name, version: '1.0.0' },
        } });
      case Method.Ping:
        return reply(id, { result: {} });
      case Method.List:
        return reply(id, { result: { tools: endpoint.tools } });
      case Method.Call: {
        const name = params?.name;
        if (!endpoint.tools.some(tool => tool.name === name)) {
          return reply(id, { result: errorResult('Unknown Aster tool.') });
        }
        const args = params.arguments ?? {};
        if (typeof args !== 'object' || Array.isArray(args)) {
          return reply(id, { error: { code: -32602, message: 'Invalid arguments' } });
        }
        return reply(id, { result: await this.call(endpoint, id, name, args, res) });
      }
      default:
        return reply(id, { error: { code: -32601, message: 'Method not found' } });
    }
  }

  private async call(
    endpoint: Endpoint, id: RequestId, tool: string, args: Record<string, unknown>, res: ServerResponse,
  ): Promise<BrowserToolResponse> {
    const controller = new AbortController();
    const { signal } = controller;
    endpoint.pending.set(id, controller);
    const cancel = () => controller.abort();
    const timer = setTimeout(cancel, endpoint.timeout);
    res.once('close', cancel);
    try {
      const cancelled = new Promise<never>((_, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
      const result = await Promise.race([
        endpoint.handler({ tool, args, signal, desktopBinding: endpoint.binding }), cancelled,
      ]);
      if (endpoint.binding && tool === BrowserScreenshotTool && !result.isError) {
        return await browserScreenshotResult(result, args, signal);
      }
      return result;
    } catch (error) {
      return errorResult(error instanceof Error ? error.message : String(error));
    } finally {
      clearTimeout(timer);
      res.off('close', cancel);
      endpoint.pending.delete(id);
    }
  }
}
