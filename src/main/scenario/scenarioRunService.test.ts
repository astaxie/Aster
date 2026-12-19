import Database from 'better-sqlite3';
import { afterEach, describe, expect, test } from 'vitest';

import { ScenarioPackageId } from '../../shared/scenario/constants';
import { ScenarioApprovalDecision, ScenarioRunStatus, ScenarioStepRunStatus, ScenarioTriggerKind } from '../../shared/scenario/runtime';
import { ScenarioRunService } from './scenarioRunService';
import { ScenarioRunStore } from './scenarioRunStore';

let db: Database.Database | undefined;

afterEach(() => {
  db?.close();
  db = undefined;
});

function fixture(): ScenarioRunService {
  db = new Database(':memory:');
  return new ScenarioRunService(new ScenarioRunStore(db));
}

function start(service: ScenarioRunService) {
  return service.start({
    runId: 'run-1', scenarioPackageId: ScenarioPackageId.ReferenceVideoRemix, agentId: 'main',
    inputDigest: 'input-1', trigger: ScenarioTriggerKind.Mobile, now: 100,
  });
}

describe('ScenarioRunService', () => {
  test('starts, resumes, and advances a scenario through its declared steps', () => {
    const service = fixture();
    expect(start(service).status).toBe(ScenarioRunStatus.Queued);
    expect(service.resume('run-1', 110).status).toBe(ScenarioRunStatus.Running);
    const first = service.beginStep('run-1', 'reference-study', 'step-1', 120);
    expect(first.attempt).toBe(1);
    expect(service.completeStep('run-1', first.stepId, first.attempt, ['artifact-1'], 130)).toMatchObject({
      status: ScenarioRunStatus.Running,
      currentStepId: 'story-and-storyboard',
      outputArtifactIds: ['artifact-1'],
    });
  });

  test('keeps a retryable failure queued and increments only the failed step attempt', () => {
    const service = fixture();
    start(service);
    service.resume('run-1', 110);
    const first = service.beginStep('run-1', 'reference-study', 'step-1', 120);
    expect(service.failStep('run-1', first.stepId, first.attempt, { code: 'network', message: 'retry', retryable: true }, 130).status).toBe(ScenarioRunStatus.Queued);
    service.resume('run-1', 140);
    const second = service.beginStep('run-1', 'reference-study', 'step-1', 150);
    expect(second.attempt).toBe(2);
  });

  test('uses approval version and submission id before continuing a mobile run', () => {
    const service = fixture();
    start(service);
    service.resume('run-1', 110);
    const first = service.beginStep('run-1', 'reference-study', 'step-1', 120);
    service.completeStep('run-1', first.stepId, first.attempt, [], 130);
    const waiting = service.requestApproval('run-1', {
      stepId: 'story-and-storyboard', requestId: 'approval-1', approvalVersion: 'v1', operationDigest: 'op-1',
      expiresAt: null, decision: ScenarioApprovalDecision.Pending, resolvedAt: null,
    }, 140);
    expect(waiting.status).toBe(ScenarioRunStatus.WaitingApproval);
    expect(service.resolveApproval('run-1', 'story-and-storyboard', 'v1', ScenarioApprovalDecision.Approved, 'submission-1', 150).status).toBe(ScenarioRunStatus.Running);
    expect(service.resolveApproval('run-1', 'story-and-storyboard', 'v1', ScenarioApprovalDecision.Denied, 'submission-2', 160).status).toBe(ScenarioRunStatus.Running);
    const second = service.beginStep('run-1', 'story-and-storyboard', 'step-2', 170);
    expect(second).toMatchObject({ attempt: 1, status: ScenarioStepRunStatus.Running });
  });
});
