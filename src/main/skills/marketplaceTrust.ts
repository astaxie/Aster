import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { MARKETPLACE_URL_PREFIX, marketplaceArchiveUrl } from '../../shared/marketplace/constants';
import { MarketplaceArchive, marketplaceArchivePath, MarketplaceCatalog, readCatalogText } from '../marketplace/localCatalog';

interface SkillPackage {
  id: string;
  url: string;
  sha256: string;
}

export function isMarketplaceSource(source: string): boolean {
  return source.startsWith(MARKETPLACE_URL_PREFIX);
}

export async function readSkillCatalog(): Promise<{ marketplace: SkillPackage[] }> {
  const catalog = JSON.parse(await readCatalogText(MarketplaceCatalog.Skills));
  if (!Array.isArray(catalog?.marketplace)) throw new Error('Missing skill marketplace catalog');
  const ids = new Set<string>();
  for (const entry of catalog.marketplace) {
    if (typeof entry?.id !== 'string' || ids.has(entry.id)
      || entry.url !== marketplaceArchiveUrl(MarketplaceArchive.Skills, entry.id)
      || typeof entry.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(entry.sha256)) {
      throw new Error('Invalid skill marketplace entry');
    }
    ids.add(entry.id);
  }
  return catalog;
}

// Never resolve a path supplied by the renderer. Extract only the exact bytes checked here.
export async function readMarketplaceSkill(source: string, expectedId?: string): Promise<Buffer> {
  const { marketplace } = await readSkillCatalog();
  const entry = marketplace.find(item => item.url === source);
  if (!entry || (expectedId !== undefined && expectedId !== entry.id)) {
    throw new Error('Unknown skill marketplace archive');
  }
  const archive = await readFile(marketplaceArchivePath(MarketplaceArchive.Skills, entry.id));
  if (createHash('sha256').update(archive).digest('hex') !== entry.sha256) {
    throw new Error(`Skill archive checksum mismatch for ${entry.id}`);
  }
  return archive;
}
