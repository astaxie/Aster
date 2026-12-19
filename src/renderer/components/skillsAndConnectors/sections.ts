import { ENABLE_EXPERT_PLAZA_UI } from '@shared/featureFlags';

export const SkillsConnectorsSection = {
  Discover: 'discover',
  Experts: 'experts',
  Teams: 'teams',
  Kits: 'kits',
  Skills: 'skills',
  Connectors: 'connectors',
} as const;
export type SkillsConnectorsSection = typeof SkillsConnectorsSection[keyof typeof SkillsConnectorsSection];

export const SKILLS_CONNECTORS_SECTION_ORDER: readonly SkillsConnectorsSection[] = [
  SkillsConnectorsSection.Discover,
  SkillsConnectorsSection.Skills,
  SkillsConnectorsSection.Connectors,
  ...(ENABLE_EXPERT_PLAZA_UI ? [SkillsConnectorsSection.Experts] : []),
  SkillsConnectorsSection.Teams,
  SkillsConnectorsSection.Kits,
];

export const SKILLS_CONNECTORS_SECTION_LABEL_KEYS: Record<SkillsConnectorsSection, string> = {
  [SkillsConnectorsSection.Discover]: 'marketplaceDiscover',
  [SkillsConnectorsSection.Experts]: 'expertPlaza',
  [SkillsConnectorsSection.Teams]: 'marketplaceTeams',
  [SkillsConnectorsSection.Kits]: 'kits',
  [SkillsConnectorsSection.Skills]: 'skills',
  [SkillsConnectorsSection.Connectors]: 'connectors',
};
