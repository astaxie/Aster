import { describe, expect, test } from 'vitest';

import { ScenarioPackageId } from './constants';
import {
  canTransitionScenarioRun,
  createScenarioRun,
  isScenarioRunTerminal,
  ScenarioRunStatus,
  ScenarioTriggerKind,
} from './runtime';

describe('scenario runtime contract', () => {
  test('creates a queued run with a stable resume point and empty outputs', () => {
    const run = createScenarioRun({
      runId: 'run-1',
      scenarioPackageId: ScenarioPackageId.LocalShopVideoCampaign,
      agentId: 'main',
      inputDigest: 'input-sha256',
      currentStepId: 'shop-fact-check',
      trigger: ScenarioTriggerKind.Mobile,
      now: 123,
      knowledgeBaseId: 'local-shop-kit',
      knowledgeBaseSnapshotId: 'snapshot-1',
    });

    expect(run).toMatchObject({
      runId: 'run-1',
      status: ScenarioRunStatus.Queued,
      currentStepId: 'shop-fact-check',
      resumeFrom: 'shop-fact-check',
      outputArtifactIds: [],
      startedAt: null,
      finishedAt: null,
      updatedAt: 123,
    });
  });

  test('allows recovery transitions and rejects transitions out of terminal states', () => {
    expect(canTransitionScenarioRun(ScenarioRunStatus.Queued, ScenarioRunStatus.Running)).toBe(true);
    expect(canTransitionScenarioRun(ScenarioRunStatus.Running, ScenarioRunStatus.WaitingApproval)).toBe(true);
    expect(canTransitionScenarioRun(ScenarioRunStatus.WaitingApproval, ScenarioRunStatus.Running)).toBe(true);
    expect(canTransitionScenarioRun(ScenarioRunStatus.Succeeded, ScenarioRunStatus.Running)).toBe(false);
    expect(isScenarioRunTerminal(ScenarioRunStatus.Failed)).toBe(true);
    expect(isScenarioRunTerminal(ScenarioRunStatus.WaitingApproval)).toBe(false);
  });
});
