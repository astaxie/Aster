import type { ScenarioPackageId } from './constants';

export const ScenarioKnowledgeBaseRefreshPolicy = {
  Manual: 'manual',
  OnRun: 'on_run',
  Scheduled: 'scheduled',
} as const;
export type ScenarioKnowledgeBaseRefreshPolicy = typeof ScenarioKnowledgeBaseRefreshPolicy[keyof typeof ScenarioKnowledgeBaseRefreshPolicy];

export const ScenarioRunStatus = {
  Queued: 'queued',
  Running: 'running',
  WaitingApproval: 'waiting_approval',
  Succeeded: 'succeeded',
  Failed: 'failed',
  Cancelled: 'cancelled',
  Expired: 'expired',
} as const;
export type ScenarioRunStatus = typeof ScenarioRunStatus[keyof typeof ScenarioRunStatus];

export const ScenarioStepRunStatus = {
  Pending: 'pending',
  Running: 'running',
  WaitingApproval: 'waiting_approval',
  Succeeded: 'succeeded',
  Failed: 'failed',
  Cancelled: 'cancelled',
  Skipped: 'skipped',
} as const;
export type ScenarioStepRunStatus = typeof ScenarioStepRunStatus[keyof typeof ScenarioStepRunStatus];

export const ScenarioTriggerKind = {
  Manual: 'manual',
  Mobile: 'mobile',
  Scheduled: 'scheduled',
  Resident: 'resident',
  Resume: 'resume',
} as const;
export type ScenarioTriggerKind = typeof ScenarioTriggerKind[keyof typeof ScenarioTriggerKind];

export const ScenarioApprovalDecision = {
  Pending: 'pending',
  Approved: 'approved',
  Denied: 'denied',
  Expired: 'expired',
} as const;
export type ScenarioApprovalDecision = typeof ScenarioApprovalDecision[keyof typeof ScenarioApprovalDecision];

export interface ScenarioRunError {
  code: string;
  message: string;
  retryable: boolean;
}

export interface ScenarioRunApproval {
  stepId: string;
  requestId: string;
  approvalVersion: string;
  operationDigest: string;
  expiresAt: number | null;
  decision: ScenarioApprovalDecision;
  resolvedAt: number | null;
  submissionId?: string;
}

export interface ScenarioRun {
  schemaVersion: 1;
  runId: string;
  scenarioPackageId: ScenarioPackageId;
  agentId: string;
  knowledgeBaseId?: string;
  knowledgeBaseSnapshotId?: string;
  trigger: ScenarioTriggerKind;
  status: ScenarioRunStatus;
  currentStepId: string;
  resumeFrom: string;
  inputDigest: string;
  sessionId?: string;
  scheduledTaskId?: string;
  scheduledTaskRunId?: string;
  approval?: ScenarioRunApproval;
  outputArtifactIds: string[];
  startedAt: number | null;
  updatedAt: number;
  finishedAt: number | null;
  actualCostCredits?: string | null;
  error?: ScenarioRunError;
}

export interface ScenarioStepRun {
  runId: string;
  stepId: string;
  /** Attempts start at one. Failed attempts remain queryable for recovery and audit. */
  attempt: number;
  status: ScenarioStepRunStatus;
  inputDigest: string;
  sessionId?: string;
  mediaTaskId?: string;
  artifactIds: string[];
  approvalId?: string;
  approvalVersion?: string;
  operationDigest?: string;
  startedAt: number | null;
  updatedAt: number;
  finishedAt: number | null;
  error?: ScenarioRunError;
}

export interface ScenarioKnowledgeBaseSnapshot {
  knowledgeBaseId: string;
  snapshotId: string;
  sourceCount: number;
  sourceDigest: string;
  updatedAt: number;
  refreshPolicy: ScenarioKnowledgeBaseRefreshPolicy;
  citationsRequired: boolean;
}

export interface CreateScenarioRunInput {
  runId: string;
  scenarioPackageId: ScenarioPackageId;
  agentId: string;
  inputDigest: string;
  currentStepId: string;
  trigger: ScenarioTriggerKind;
  now: number;
  knowledgeBaseId?: string;
  knowledgeBaseSnapshotId?: string;
  sessionId?: string;
  scheduledTaskId?: string;
}

export function createScenarioRun(input: CreateScenarioRunInput): ScenarioRun {
  return {
    schemaVersion: 1,
    runId: input.runId,
    scenarioPackageId: input.scenarioPackageId,
    agentId: input.agentId,
    ...(input.knowledgeBaseId ? { knowledgeBaseId: input.knowledgeBaseId } : {}),
    ...(input.knowledgeBaseSnapshotId ? { knowledgeBaseSnapshotId: input.knowledgeBaseSnapshotId } : {}),
    trigger: input.trigger,
    status: ScenarioRunStatus.Queued,
    currentStepId: input.currentStepId,
    resumeFrom: input.currentStepId,
    inputDigest: input.inputDigest,
    ...(input.sessionId ? { sessionId: input.sessionId } : {}),
    ...(input.scheduledTaskId ? { scheduledTaskId: input.scheduledTaskId } : {}),
    outputArtifactIds: [],
    startedAt: null,
    updatedAt: input.now,
    finishedAt: null,
  };
}

const TERMINAL_RUN_STATUSES = new Set<ScenarioRunStatus>([
  ScenarioRunStatus.Succeeded,
  ScenarioRunStatus.Failed,
  ScenarioRunStatus.Cancelled,
  ScenarioRunStatus.Expired,
]);

export function isScenarioRunTerminal(status: ScenarioRunStatus): boolean {
  return TERMINAL_RUN_STATUSES.has(status);
}

export function canTransitionScenarioRun(
  from: ScenarioRunStatus,
  to: ScenarioRunStatus,
): boolean {
  if (from === to) return true;
  if (isScenarioRunTerminal(from)) return false;
  if (from === ScenarioRunStatus.Queued) {
    return to === ScenarioRunStatus.Running || to === ScenarioRunStatus.Cancelled || to === ScenarioRunStatus.Expired;
  }
  if (from === ScenarioRunStatus.Running) {
    return to === ScenarioRunStatus.WaitingApproval || to === ScenarioRunStatus.Succeeded || to === ScenarioRunStatus.Failed || to === ScenarioRunStatus.Cancelled;
  }
  if (from === ScenarioRunStatus.WaitingApproval) {
    return to === ScenarioRunStatus.Running || to === ScenarioRunStatus.Failed || to === ScenarioRunStatus.Cancelled || to === ScenarioRunStatus.Expired;
  }
  return false;
}
