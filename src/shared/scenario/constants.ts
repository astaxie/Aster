import { FeaturedSkillId } from '../skills/constants';

export const ScenarioPackageId = {
  BrandShortfilmRemix: FeaturedSkillId.BrandShortfilmRemix,
  MarketingGrowth: FeaturedSkillId.MarketingGrowth,
  ReferenceVideoRemix: FeaturedSkillId.ReferenceVideoRemix,
  LocalShopVideoCampaign: FeaturedSkillId.LocalShopVideoCampaign,
  OpcVideoSalesKit: FeaturedSkillId.OpcVideoSalesKit,
  VideoRemixBatch: FeaturedSkillId.VideoRemixBatch,
} as const;
export type ScenarioPackageId = typeof ScenarioPackageId[keyof typeof ScenarioPackageId];

export const ScenarioInputKind = {
  Text: 'text',
  File: 'file',
  Media: 'media',
} as const;
export type ScenarioInputKind = typeof ScenarioInputKind[keyof typeof ScenarioInputKind];

export const ScenarioStepKind = {
  Research: 'research',
  Transform: 'transform',
  Generate: 'generate',
  Review: 'review',
  Deliver: 'deliver',
} as const;
export type ScenarioStepKind = typeof ScenarioStepKind[keyof typeof ScenarioStepKind];

export const ScenarioOutputKind = {
  Artifact: 'artifact',
  Table: 'table',
  Media: 'media',
  Draft: 'draft',
} as const;
export type ScenarioOutputKind = typeof ScenarioOutputKind[keyof typeof ScenarioOutputKind];

export const ScenarioPermission = {
  ReadWorkspace: 'read_workspace',
  WebSearch: 'web_search',
  GenerateMedia: 'generate_media',
  WriteArtifacts: 'write_artifacts',
  CreateDrafts: 'create_drafts',
} as const;
export type ScenarioPermission = typeof ScenarioPermission[keyof typeof ScenarioPermission];

export const ScenarioExecutionMode = {
  OneShot: 'one-shot',
  Resident: 'resident',
} as const;
export type ScenarioExecutionMode = typeof ScenarioExecutionMode[keyof typeof ScenarioExecutionMode];

export const ScenarioApprovalPolicy = {
  DraftOnly: 'draft_only',
  BeforeExternalAction: 'before_external_action',
} as const;
export type ScenarioApprovalPolicy = typeof ScenarioApprovalPolicy[keyof typeof ScenarioApprovalPolicy];

export const ScenarioScheduleKind = {
  Cron: 'cron',
  Every: 'every',
} as const;
export type ScenarioScheduleKind = typeof ScenarioScheduleKind[keyof typeof ScenarioScheduleKind];

export interface ScenarioLocalizedText {
  zh: string;
  en: string;
}

export interface ScenarioInput {
  id: string;
  kind: ScenarioInputKind;
  label: ScenarioLocalizedText;
  required: boolean;
  accepts?: readonly string[];
}

export interface ScenarioStep {
  id: string;
  kind: ScenarioStepKind;
  label: ScenarioLocalizedText;
  produces: readonly string[];
  dependsOn?: readonly string[];
  requiresApproval?: boolean;
}

export interface ScenarioOutput {
  id: string;
  kind: ScenarioOutputKind;
  label: ScenarioLocalizedText;
  required: boolean;
}

export interface ScenarioBudget {
  maxMediaTasks?: number;
  maxVideoSeconds?: number;
  maxExternalDrafts?: number;
  requiresCostApproval: boolean;
}

export interface ScenarioSchedule {
  kind: ScenarioScheduleKind;
  expr?: string;
  everyMs?: number;
  tz?: string;
}

export interface ScenarioExecution {
  mode: ScenarioExecutionMode;
  botPresetId?: string;
  knowledgeBaseTemplateId?: string;
  defaultSchedule?: ScenarioSchedule;
  approvalPolicy: ScenarioApprovalPolicy;
}

export interface ScenarioPackage {
  schemaVersion: 1;
  id: ScenarioPackageId;
  skillId: string;
  name: ScenarioLocalizedText;
  description: ScenarioLocalizedText;
  triggers: readonly string[];
  inputs: readonly ScenarioInput[];
  steps: readonly ScenarioStep[];
  outputs: readonly ScenarioOutput[];
  permissions: readonly ScenarioPermission[];
  budget: ScenarioBudget;
  approvalBeforeStepIds: readonly string[];
  resumeFrom: string;
  execution: ScenarioExecution;
}
