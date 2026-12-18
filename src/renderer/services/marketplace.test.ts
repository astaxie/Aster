import { describe, expect, test, vi } from 'vitest';

import { BOT_TEAMS, loadMarketplaceCatalogs, matchesMarketplaceQuery, memberSearchText, teamSearchText } from './marketplace';

vi.mock('./agent', () => ({ agentService: { loadExpertCatalog: vi.fn().mockRejectedValue(new Error('unavailable')) } }));
vi.mock('./kit', () => ({ kitService: { fetchMarketplaceCatalog: vi.fn().mockResolvedValue({ kits: [] }) } }));
vi.mock('./mcp', () => ({ mcpService: { fetchMarketplace: vi.fn().mockResolvedValue({ registry: [] }) } }));
vi.mock('./skill', () => ({ skillService: { fetchMarketplaceSkills: vi.fn().mockResolvedValue({ skills: [] }) } }));

describe('team discovery', () => {
  test('keeps teams discoverable when another catalog is unavailable', async () => {
    const catalog = await loadMarketplaceCatalogs();
    expect(catalog.incomplete).toBe(true);
    expect(catalog.teams).toEqual(BOT_TEAMS);
  });

  test('finds a colleague by group name and responsibility without matching other roles in the group', () => {
    const team = BOT_TEAMS[0];
    const [lead, reviewer] = team.members;
    const text = memberSearchText(team, reviewer);
    expect(matchesMarketplaceQuery(text, `${team.name.zh} ${reviewer.description.en}`)).toBe(true);
    expect(matchesMarketplaceQuery(text, lead.name.zh)).toBe(false);
  });

  test('matches all search terms across localized team names and member responsibilities', () => {
    const team = BOT_TEAMS[0];
    const text = teamSearchText(team);
    const member = team.members[1];
    expect(matchesMarketplaceQuery(text, `  ${team.name.zh}  ${member.name.en.toUpperCase()} `)).toBe(true);
    expect(matchesMarketplaceQuery(text, `${member.id} ${member.description.zh}`)).toBe(true);
    expect(matchesMarketplaceQuery(text, `${member.id} no-such-role`)).toBe(false);
    expect(matchesMarketplaceQuery(text, '  ')).toBe(true);
  });
});
