import Database from 'better-sqlite3';
import { afterEach, describe, expect, test } from 'vitest';

import { ScenarioPackageId } from '../../shared/scenario/constants';
import { createScenarioRun, ScenarioApprovalDecision, ScenarioRunStatus, ScenarioStepRunStatus, ScenarioTriggerKind } from '../../shared/scenario/runtime';
import { ScenarioRunStore } from './scenarioRunStore';

let db: Database.Database | undefined;

afterEach(() => {
  db?.close();
  db = undefined;
});

function fixture(): ScenarioRunStore {
  db = new Database(':memory:');
  return new ScenarioRunStore(db);
}

function makeRun() {
  return createScenarioRun({
    runId: 'run-1',
    scenarioPackageId: ScenarioPackageId.LocalShopVideoCampaign,
    agentId: 'main',
    inputDigest: 'input-1',
    currentStepId: 'shop-fact-check',
    trigger: ScenarioTriggerKind.Mobile,
    now: 100,
  });
}

describe('ScenarioRunStore', () => {
  test('persists a run and keeps failed step attempts instead of overwriting history', () => {
    const store = fixture();
    store.create(makeRun());
    store.saveStep({
      runId: 'run-1', stepId: 'shop-fact-check', attempt: 1, status: ScenarioStepRunStatus.Failed,
      inputDigest: 'step-1', artifactIds: [], startedAt: 100, updatedAt: 120, finishedAt: 120,
      error: { code: 'temporary', message: 'retry', retryable: true },
    });
    store.saveStep({
      runId: 'run-1', stepId: 'shop-fact-check', attempt: 2, status: ScenarioStepRunStatus.Succeeded,
      inputDigest: 'step-1', artifactIds: ['artifact-1'], startedAt: 130, updatedAt: 150, finishedAt: 150,
    });

    expect(store.get('run-1')?.inputDigest).toBe('input-1');
    expect(store.getStepRuns('run-1').map(step => [step.attempt, step.status])).toEqual([
      [1, ScenarioStepRunStatus.Failed],
      [2, ScenarioStepRunStatus.Succeeded],
    ]);
  });

  test('applies one approval submission once and rejects a conflicting second decision', () => {
    const store = fixture();
    const run = makeRun();
    store.create({
      ...run,
      status: ScenarioRunStatus.WaitingApproval,
      approval: {
        stepId: 'storyboard-and-shot-list',
        requestId: 'approval-1',
        approvalVersion: 'v1',
        operationDigest: 'op-1',
        expiresAt: null,
        decision: ScenarioApprovalDecision.Pending,
        resolvedAt: null,
      },
    });

    expect(store.resolveApproval('run-1', 'storyboard-and-shot-list', 'v1', ScenarioApprovalDecision.Approved, 'submission-1', 200)).toBe(true);
    expect(store.resolveApproval('run-1', 'storyboard-and-shot-list', 'v1', ScenarioApprovalDecision.Approved, 'submission-1', 201)).toBe(true);
    expect(store.resolveApproval('run-1', 'storyboard-and-shot-list', 'v1', ScenarioApprovalDecision.Denied, 'submission-2', 202)).toBe(false);
    expect(store.get('run-1')?.approval?.decision).toBe(ScenarioApprovalDecision.Approved);
  });

  test('moves interrupted running work back to queued recovery state', () => {
    const store = fixture();
    store.create({ ...makeRun(), status: ScenarioRunStatus.Running });
    store.saveStep({
      runId: 'run-1', stepId: 'shop-fact-check', attempt: 1, status: ScenarioStepRunStatus.Running,
      inputDigest: 'step-1', artifactIds: [], startedAt: 100, updatedAt: 110, finishedAt: null,
    });

    expect(store.recoverRunning(300)).toBe(1);
    expect(store.get('run-1')?.status).toBe(ScenarioRunStatus.Queued);
    expect(store.getStepRuns('run-1')[0]?.status).toBe(ScenarioStepRunStatus.Failed);
    expect(store.getStepRuns('run-1')[0]?.error?.retryable).toBe(true);
  });

  test('deduplicates journal events by idempotency key', () => {
    const store = fixture();
    store.create(makeRun());
    const event = { eventId: 'event-1', runId: 'run-1', sequence: 1, idempotencyKey: 'step:1', kind: 'step_started', payload: {}, createdAt: 100 };
    expect(store.appendEvent(event)).toBe(true);
    expect(store.appendEvent({ ...event, eventId: 'event-2' })).toBe(false);
  });
});
