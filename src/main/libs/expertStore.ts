import { createHash } from 'node:crypto';
import path from 'node:path';

import { parseAgentAvatarImageUrl, RemoteExpertAvatar } from '../../shared/agent/avatar';
import { parseExpertCatalog } from '../../shared/agent/expertCatalogValidation';
import type { ExpertCatalog } from '../../shared/agent/presets';
import { usageFailureCode, type UsageParams } from '../../shared/analytics/usage';
import { MarketplaceCatalog, marketplaceRoot, readCatalogText } from '../marketplace/localCatalog';

const MAX_CATALOG_BYTES = 4 * 1024 * 1024;
const REFRESH_INTERVAL_MS = 5 * 60 * 1000;
const RETRY_INTERVAL_MS = 30 * 1000;

interface ExpertStoreOptions {
  onLoad?: (fields: UsageParams) => void;
  onRemoteAvatarKeysChanged?: () => void;
}

function parseLocalCatalog(content: string): ExpertCatalog {
  if (Buffer.byteLength(content) > MAX_CATALOG_BYTES) throw new Error('Expert catalog too large');
  const catalog = parseExpertCatalog(JSON.parse(content));
  const directory = path.join(marketplaceRoot(), 'expert-tools').replaceAll('\\', '/');
  for (const expert of catalog.experts) {
    expert.systemPrompt = expert.systemPrompt.replaceAll('{{expertTools}}', () => directory);
    expert.systemPromptEn = expert.systemPromptEn.replaceAll('{{expertTools}}', () => directory);
  }
  return catalog;
}

/** The bundled catalog is the sole source, including when a previous desktop release populated a disk cache. */
export class ExpertStore {
  static readonly catalogId = MarketplaceCatalog.Experts;
  private catalog?: ExpertCatalog;
  private pending?: Promise<ExpertCatalog>;
  private refreshAfter = 0;
  private avatarKeys?: ReadonlyMap<string, string>;

  constructor(private readonly options: ExpertStoreOptions = {}) {}

  getCatalog(): Promise<ExpertCatalog> {
    if (this.pending) return this.pending;
    if (this.catalog && this.refreshAfter > Date.now()) return Promise.resolve(this.catalog);
    this.pending = this.load().finally(() => { this.pending = undefined; });
    return this.pending;
  }

  /** Desktop projection remains non-blocking while the plaza reads its local catalog. */
  getRemoteAvatarKeys(): ReadonlyMap<string, string> | undefined {
    if (!this.pending && Date.now() >= this.refreshAfter) {
      void this.getCatalog().catch(() => { /* load sets the retry deadline */ });
    }
    return this.avatarKeys;
  }

  private setAvatarKeys(catalog: ExpertCatalog): void {
    const keys = new Map<string, string>();
    for (const expert of catalog.experts) {
      const icon = parseAgentAvatarImageUrl(expert.icon);
      if (!icon || keys.has(icon)) continue;
      keys.set(icon, RemoteExpertAvatar.UrlPrefix + createHash('sha256').update(icon).digest('hex'));
    }
    const previous = this.avatarKeys;
    if (previous && previous.size === keys.size && [...keys.keys()].every(key => previous.has(key))) return;
    this.avatarKeys = keys;
    try { this.options.onRemoteAvatarKeysChanged?.(); } catch (error) {
      console.warn('[ExpertStore] Failed to notify remote avatar change:', error);
    }
  }

  private async load(): Promise<ExpertCatalog> {
    const startedAt = Date.now();
    let phase: ExpertCatalogLoadPhase = ExpertCatalogLoadPhase.Catalog;
    try {
      const content = await readCatalogText(ExpertStore.catalogId);
      phase = ExpertCatalogLoadPhase.Validation;
      this.catalog = parseLocalCatalog(content);
      this.setAvatarKeys(this.catalog);
      this.refreshAfter = Date.now() + REFRESH_INTERVAL_MS;
      this.reportLoad({ outcome: 'succeeded', catalogVersion: this.catalog.version, durationMs: Date.now() - startedAt, cacheFallback: false });
      return this.catalog;
    } catch (error) {
      this.reportLoad({ outcome: 'failed', failureStage: phase, failureCode: usageFailureCode(error),
        cacheFallback: Boolean(this.catalog), catalogVersion: this.catalog?.version, durationMs: Date.now() - startedAt });
      this.refreshAfter = Date.now() + RETRY_INTERVAL_MS;
      if (!this.catalog) throw error;
      console.warn('[ExpertStore] Using cached catalog after refresh failure:', error);
      return this.catalog;
    }
  }

  private reportLoad(fields: UsageParams): void {
    try { this.options.onLoad?.(fields); } catch { /* Reporting must not affect catalog availability. */ }
  }
}

const ExpertCatalogLoadPhase = { Catalog: 'catalog', Validation: 'validation' } as const;
type ExpertCatalogLoadPhase = typeof ExpertCatalogLoadPhase[keyof typeof ExpertCatalogLoadPhase];
