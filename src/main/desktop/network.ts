import { execFile } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { promisify } from 'node:util';

import type { EnvHttpProxyAgent } from 'undici';

import { DesktopBrand } from '../../shared/app/constants';
import { ArtifactBrowserPartition } from '../../shared/artifactPreview/constants';
import { AgentBrowserPartition } from '../../shared/browserWebAccess/constants';
import { LegacyDesktop } from '../../shared/migration/legacyDesktop';
import { app } from './app';
import { incoming, request, send } from './transport';
import type { WebContents } from './windows';

export interface DownloadItem {
  getURLChain(): string[];
  getFilename(): string;
}
type HeaderMap = Record<string, string[] | string>;
type Filter = { urls: string[]; types?: string[] };
type BeforeRequest = (details: { url: string }, callback: (decision: { cancel: boolean }) => void) => void;
type HeadersHandler = (
  details: { url: string; webContentsId: number; responseHeaders: Record<string, string[]> },
  callback: (decision: { responseHeaders: HeaderMap }) => void,
) => void;

function matches(filter: Filter, url: string, type: string): boolean {
  if (filter.types && !filter.types.includes(type)) return false;
  return filter.urls.some(pattern => {
    const expression = pattern.split('*').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*');
    return new RegExp(`^${expression}$`, 'i').test(url);
  });
}

class WebRequest {
  private before?: BeforeRequest;
  private filter?: Filter;
  private headers?: HeadersHandler;

  onBeforeRequest(filterOrHandler: Filter | BeforeRequest, handler?: BeforeRequest): void {
    this.filter = typeof filterOrHandler === 'function' ? undefined : filterOrHandler;
    this.before = typeof filterOrHandler === 'function' ? filterOrHandler : handler;
  }
  onHeadersReceived(handler: HeadersHandler): void { this.headers = handler; }

  allows(url: string): boolean {
    if (!this.before || (this.filter && !matches(this.filter, url, 'mainFrame'))) return true;
    let allowed = false;
    this.before({ url }, decision => { allowed = decision.cancel === false; });
    return allowed;
  }
  responseHeaders(url: string, webContentsId: number, responseHeaders: Record<string, string[]> = {}): HeaderMap {
    let result: HeaderMap = responseHeaders;
    this.headers?.({ url, webContentsId, responseHeaders }, decision => { result = decision.responseHeaders; });
    return result;
  }
}

type PermissionDetails = { isMainFrame: boolean; requestingUrl?: string; mediaTypes?: string[] };
type PermissionRequest = (
  contents: WebContents, permission: string, callback: (allowed: boolean) => void, details: PermissionDetails,
) => void;
type PermissionCheck = (contents: WebContents, permission: string) => boolean;

export class Session extends EventEmitter {
  readonly webRequest = new WebRequest();
  readonly cookies = { flushStore: () => this.storage('flush') };
  private ask?: PermissionRequest;
  private check?: PermissionCheck;
  private agent?: EnvHttpProxyAgent;
  private useSystemProxy = false;

  constructor(readonly partition: string, readonly cache = true) { super(); }

  // WebKit derives a website data store UUID from this exact string, including the account suffix.
  get nativePartition(): string {
    if (!app.usesLegacyWebViewStorage) return this.partition;
    if (this.partition === ArtifactBrowserPartition.Default || this.partition === AgentBrowserPartition.Default
      || this.partition.startsWith(`${AgentBrowserPartition.Default}-`)) {
      return this.partition.replace(DesktopBrand.Id, LegacyDesktop.ShortId);
    }
    return this.partition;
  }

  setPermissionRequestHandler(handler: PermissionRequest): void { this.ask = handler; }
  setPermissionCheckHandler(handler: PermissionCheck): void { this.check = handler; }
  requestPermission(contents: WebContents, permission: string, details: PermissionDetails): Promise<boolean> {
    const ask = this.ask;
    if (!ask || this.check?.(contents, permission) === false) return Promise.resolve(false);
    return new Promise(resolve => ask(contents, permission, resolve, details));
  }
  private storage(action: string, storages?: string[]): Promise<void> {
    return request({ type: 'storage', partition: this.nativePartition, action, storages });
  }
  clearCache(): Promise<void> { return this.storage('cache'); }
  clearData({ dataTypes, origins }: { dataTypes: string[]; origins: string[] }): Promise<void> {
    if (dataTypes.length !== 1 || dataTypes[0] !== 'cache') throw new Error('Only HTTP cache clearing supports origin filters');
    return request({ type: 'storage', partition: this.nativePartition, action: 'cache', origins });
  }
  clearStorageData(options?: { storages?: string[] }): Promise<void> { return this.storage('clear', options?.storages); }
  flushStorageData(): void {
    void this.storage('flush').catch(error => console.warn('[Session] Could not flush profile', error));
  }
  async setProxy({ mode }: { mode: 'system' | 'direct' }): Promise<void> {
    this.useSystemProxy = mode === 'system';
    const previous = this.agent;
    this.agent = undefined;
    await previous?.close();
  }
  async resolveProxy(targetUrl: string): Promise<string> {
    const secure = new URL(targetUrl).protocol === 'https:';
    const env = secure ? process.env.https_proxy ?? process.env.HTTPS_PROXY : process.env.http_proxy ?? process.env.HTTP_PROXY;
    if (env) return env;
    if (process.platform === 'darwin') {
      const { stdout } = await promisify(execFile)('/usr/sbin/scutil', ['--proxy'], { timeout: 1500 });
      const prefix = secure ? 'HTTPS' : 'HTTP';
      const setting = (name: string) => stdout.match(new RegExp(`\\b${prefix}${name}\\s*:\\s*(\\S+)`))?.[1];
      const host = setting('Proxy');
      const port = setting('Port');
      if (setting('Enable') === '1' && host && port) return `PROXY ${host}:${port}`;
    }
    return 'DIRECT';
  }
  async fetch(input: string | URL | Request, options?: RequestInit): Promise<Response> {
    const url = input instanceof Request ? input.url : input.toString();
    if (!this.webRequest.allows(url)) throw new Error('Request blocked by desktop session');
    const init: RequestInit & { dispatcher?: EnvHttpProxyAgent } = { ...options };
    if (this.useSystemProxy) {
      // Load the dispatcher only for proxied requests. Keep dispatch synchronous
      // with the policy check so setProxy cannot interleave and retire the agent.
      if (!this.agent) {
        const { EnvHttpProxyAgent } = require('undici') as typeof import('undici');
        this.agent = new EnvHttpProxyAgent();
      }
      init.dispatcher = this.agent;
    }
    return fetch(input, init);
  }
}

const partitions = new Map<string, Session>();
function fromPartition(partition: string, options?: { cache?: boolean }): Session {
  const existing = partitions.get(partition);
  if (existing) return existing;
  const created = new Session(partition, options?.cache);
  partitions.set(partition, created);
  return created;
}
export const session = { defaultSession: fromPartition(''), fromPartition };
export const net = { fetch: session.defaultSession.fetch.bind(session.defaultSession) as typeof fetch };

const handlers = new Map<string, (req: Request) => Promise<Response> | Response>();
const schemes = new Set<string>();
export const protocol = {
  registerSchemesAsPrivileged(entries: { scheme: string; privileges: Record<string, boolean> }[]): void {
    for (const { scheme, privileges } of entries) {
      if (privileges.bypassCSP || privileges.corsEnabled) throw new Error('Unsafe protocol privileges');
      if (schemes.has(scheme)) continue;
      schemes.add(scheme);
      send({ type: 'protocol', scheme });
    }
  },
  handle(scheme: string, handler: (req: Request) => Promise<Response> | Response): void {
    if (!schemes.has(scheme)) throw new Error(`Unregistered desktop scheme: ${scheme}`);
    handlers.set(scheme, handler);
  },
};

incoming.on('protocol', async ({ scheme, url, request: id, method, headers }) => {
  const reply = { type: 'protocol-response', request: id };
  try {
    const handler = handlers.get(scheme);
    if (!handler || new URL(url).protocol !== `${scheme}:`) throw new Error('Unknown protocol');
    const response = await handler(new Request(url, { method, headers }));
    const body = Buffer.from(await response.arrayBuffer()).toString('base64');
    send({ ...reply, status: response.status, headers: Object.fromEntries(response.headers), body });
  } catch (error) {
    console.warn('[Protocol] Failed to serve desktop resource', error);
    send({ ...reply, status: 404, headers: {}, body: '' });
  }
});
