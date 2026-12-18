import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { app } from '@desktop';

import { MarketplaceArchive } from '../../shared/marketplace/constants';

export { MarketplaceArchive };

export const MarketplaceCatalog = {
  Experts: 'experts.json',
  Teams: 'teams.json',
  Kits: 'kits.json',
  Skills: 'skills.json',
  Connectors: 'connectors.json',
} as const;
export type MarketplaceCatalog = typeof MarketplaceCatalog[keyof typeof MarketplaceCatalog];

export function marketplaceRoot(): string {
  return path.join(app.getAppPath(), 'resources', 'marketplace');
}

export function readCatalogText(catalog: MarketplaceCatalog): Promise<string> {
  return readFile(path.join(marketplaceRoot(), catalog), 'utf8');
}

export function marketplaceArchivePath(kind: MarketplaceArchive, id: string): string {
  if (!/^[a-z0-9][a-z0-9_.-]*$/i.test(id)) throw new Error('Invalid marketplace archive ID');
  return path.join(marketplaceRoot(), kind, `${id}.zip`);
}
