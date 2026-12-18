export const MarketplaceArchive = {
  Kits: 'kits',
  Skills: 'skills',
} as const;
export type MarketplaceArchive = typeof MarketplaceArchive[keyof typeof MarketplaceArchive];

// Internal references travel over IPC. Only the main process resolves them to files.
export const MARKETPLACE_URL_PREFIX = 'aster://marketplace/';

export function marketplaceArchiveUrl(kind: MarketplaceArchive, id: string): string {
  return `${MARKETPLACE_URL_PREFIX}${kind}/${id}.zip`;
}
