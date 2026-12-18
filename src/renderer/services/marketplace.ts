import type { PresetAgent } from '@shared/agent/presets';
import type { BotTeamMember, BotTeamTemplate } from '@shared/bots/teams';
import { ENABLE_EXPERT_PLAZA_UI } from '@shared/featureFlags';

import teamCatalog from '../../../resources/marketplace/teams.json';
import { bundledMarketplace } from '../data/mcpRegistry';
import type { MarketplaceKit } from '../types/kit';
import type { McpRegistryEntry } from '../types/mcp';
import type { MarketplaceSkill } from '../types/skill';
import { agentService } from './agent';
import { kitService } from './kit';
import { mcpService } from './mcp';
import { skillService } from './skill';

export const BOT_TEAMS: readonly BotTeamTemplate[] = teamCatalog.teams;

export interface MarketplaceCatalogs {
  experts: PresetAgent[];
  teams: readonly BotTeamTemplate[];
  skills: MarketplaceSkill[];
  connectors: McpRegistryEntry[];
  kits: MarketplaceKit[];
  incomplete: boolean;
}

export function memberSearchText(team: BotTeamTemplate, member: BotTeamMember): string {
  return [
    team.id, team.name.zh, team.name.en,
    member.id, member.name.zh, member.name.en, member.description.zh, member.description.en,
  ].join(' ');
}

export function teamSearchText(team: BotTeamTemplate): string {
  return [
    team.id, team.name.zh, team.name.en, team.description.zh, team.description.en,
    team.starter.zh, team.starter.en,
    ...team.members.map(member => memberSearchText(team, member)),
  ].join(' ');
}

export function matchesMarketplaceQuery(text: string, query: string): boolean {
  const normalized = text.toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every(term => normalized.includes(term));
}

export async function loadMarketplaceCatalogs(): Promise<MarketplaceCatalogs> {
  const [experts, skills, connectors, kits] = await Promise.allSettled([
    ENABLE_EXPERT_PLAZA_UI ? agentService.loadExpertCatalog() : Promise.resolve({ experts: [] }),
    skillService.fetchMarketplaceSkills(),
    mcpService.fetchMarketplace(),
    kitService.fetchMarketplaceCatalog(),
  ]);
  return {
    experts: experts.status === 'fulfilled' ? experts.value.experts : [],
    teams: BOT_TEAMS,
    skills: skills.status === 'fulfilled' ? skills.value.skills : [],
    connectors: connectors.status === 'fulfilled' && connectors.value ? connectors.value.registry : bundledMarketplace.registry,
    kits: kits.status === 'fulfilled' ? kits.value.kits : [],
    incomplete: experts.status === 'rejected' || skills.status === 'rejected' || !skills.value.skills.length
      || connectors.status === 'rejected' || !connectors.value || kits.status === 'rejected' || !!kits.value.error,
  };
}
