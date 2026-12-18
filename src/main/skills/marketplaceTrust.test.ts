import JSZip from 'jszip';
import { expect, test, vi } from 'vitest';

import { MarketplaceArchive, marketplaceArchiveUrl } from '../../shared/marketplace/constants';
import { marketplaceArchivePath } from '../marketplace/localCatalog';
import { readMarketplaceSkill, readSkillCatalog } from './marketplaceTrust';

vi.mock('@desktop', () => ({ app: { getAppPath: () => process.cwd() } }));

test('each published Aster skill resolves to a verified local archive with the declared folder ID', async () => {
  const { marketplace } = await readSkillCatalog();
  expect(marketplace.length).toBeGreaterThan(0);
  for (const { id, url } of marketplace) {
    const zip = await JSZip.loadAsync(await readMarketplaceSkill(url, id));
    expect(zip.file(`${id}/SKILL.md`), id).toBeTruthy();
  }
});

test('a package cannot upgrade another skill or escape the marketplace directory', async () => {
  const source = marketplaceArchiveUrl(MarketplaceArchive.Skills, 'weather');
  await expect(readMarketplaceSkill(source, 'article-writer')).rejects.toThrow('Unknown skill');
  expect(() => marketplaceArchivePath(MarketplaceArchive.Skills, '../weather')).toThrow('Invalid marketplace');
});
