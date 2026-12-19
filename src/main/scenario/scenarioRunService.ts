import type { ScenarioPackage, ScenarioPackageId } from '../../shared/scenario/constants';
import {
  getScenarioPackage,
} from '../../shared/scenario/packages';
import {
  canTransitionScenarioRun,
  createScenarioRun,
  ScenarioApprovalDecision,
  type ScenarioRun,
  type ScenarioRunApproval,
  type ScenarioRunError,
  ScenarioRunStatus,
  type ScenarioStepRun,
  ScenarioStepRunStatus,
  type ScenarioTriggerKind,
} from '../../shared/scenario/runtime';
import { ScenarioRunStore } from './scenarioRunStore';

export interface StartScenarioRunInput {
  runId: string;
  scenarioPackageId: ScenarioPackageId;
  agentId: string;
  inputDigest: string;
  trigger: ScenarioTriggerKind;
  now: number;
  knowledgeBaseId?: string;
  knowledgeBaseSnapshotId?: string;
  sessionId?: string;
  scheduledTaskId?: string;
}

export class ScenarioRunService {
  constructor(private readonly store: ScenarioRunStore) {}

  start(input: StartScenarioRunInput): ScenarioRun {
    const scenario = this.requirePackage(input.scenarioPackageId);
    return this.store.create(createScenarioRun({
      ...input,
      currentStepId: scenario.resumeFrom,
    }));
  }

  resume(runId: string, now: number): ScenarioRun {
    const run = this.requireRun(runId);
    if (run.status !== ScenarioRunStatus.Queued || !canTransitionScenarioRun(run.status, ScenarioRunStatus.Running)) {
      throw new Error('[ScenarioRunService] run cannot resume from its current status');
    }
    const next: ScenarioRun = {
      ...run,
      status: ScenarioRunStatus.Running,
      startedAt: run.startedAt ?? now,
      updatedAt: now,
      error: undefined,
    };
    this.store.save(next);
    return next;
  }

  beginStep(runId: string, stepId: string, inputDigest: string, now: number): ScenarioStepRun {
    const run = this.requireRun(runId);
    const scenario = this.requirePackage(run.scenarioPackageId);
    if (run.status !== ScenarioRunStatus.Running || run.currentStepId !== stepId || !scenario.steps.some(step => step.id === stepId)) {
      throw new Error('[ScenarioRunService] step is not the current runnable step');
    }
    const previousAttempts = this.store.getStepRuns(runId).filter(step => step.stepId === stepId);
    const step: ScenarioStepRun = {
      runId,
      stepId,
      attempt: previousAttempts.reduce((max, item) => Math.max(max, item.attempt), 0) + 1,
      status: ScenarioStepRunStatus.Running,
      inputDigest,
      artifactIds: [],
      startedAt: now,
      updatedAt: now,
      finishedAt: null,
    };
    this.store.saveStep(step);
    return step;
  }

  completeStep(runId: string, stepId: string, attempt: number, artifactIds: string[], now: number): ScenarioRun {
    const run = this.requireRun(runId);
    const step = this.findStepRun(runId, stepId, attempt);
    if (run.status !== ScenarioRunStatus.Running || step.status !== ScenarioStepRunStatus.Running) {
      throw new Error('[ScenarioRunService] step is not running');
    }
    this.store.saveStep({ ...step, status: ScenarioStepRunStatus.Succeeded, artifactIds, updatedAt: now, finishedAt: now });
    const scenario = this.requirePackage(run.scenarioPackageId);
    const nextStep = this.findNextStep(scenario, stepId, this.store.getStepRuns(runId));
    const outputArtifactIds = [...new Set([...run.outputArtifactIds, ...artifactIds])];
    const next: ScenarioRun = nextStep
      ? { ...run, currentStepId: nextStep.id, outputArtifactIds, updatedAt: now, error: undefined }
      : { ...run, status: ScenarioRunStatus.Succeeded, currentStepId: stepId, outputArtifactIds, updatedAt: now, finishedAt: now, error: undefined };
    this.store.save(next);
    return next;
  }

  failStep(runId: string, stepId: string, attempt: number, error: ScenarioRunError, now: number): ScenarioRun {
    const run = this.requireRun(runId);
    const step = this.findStepRun(runId, stepId, attempt);
    if (step.status !== ScenarioStepRunStatus.Running) throw new Error('[ScenarioRunService] step is not running');
    this.store.saveStep({ ...step, status: ScenarioStepRunStatus.Failed, updatedAt: now, finishedAt: now, error });
    const nextStatus = error.retryable ? ScenarioRunStatus.Queued : ScenarioRunStatus.Failed;
    const next = { ...run, status: nextStatus, updatedAt: now, finishedAt: error.retryable ? null : now, error };
    this.store.save(next);
    return next;
  }

  requestApproval(
    runId: string,
    approval: ScenarioRunApproval,
    now: number,
  ): ScenarioRun {
    const run = this.requireRun(runId);
    const scenario = this.requirePackage(run.scenarioPackageId);
    if (run.status !== ScenarioRunStatus.Running || !scenario.approvalBeforeStepIds.includes(approval.stepId) || run.currentStepId !== approval.stepId) {
      throw new Error('[ScenarioRunService] approval does not belong to the current scenario step');
    }
    const next = { ...run, status: ScenarioRunStatus.WaitingApproval, approval, updatedAt: now };
    this.store.save(next);
    return next;
  }

  resolveApproval(
    runId: string,
    stepId: string,
    approvalVersion: string,
    decision: Exclude<ScenarioApprovalDecision, typeof ScenarioApprovalDecision.Pending>,
    submissionId: string,
    now: number,
  ): ScenarioRun {
    const applied = this.store.resolveApproval(runId, stepId, approvalVersion, decision, submissionId, now);
    const run = this.requireRun(runId);
    if (!applied || run.status !== ScenarioRunStatus.WaitingApproval) return run;
    if (decision === ScenarioApprovalDecision.Approved) {
      const next: ScenarioRun = { ...run, status: ScenarioRunStatus.Running, updatedAt: now, error: undefined };
      this.store.save(next);
      return next;
    }
    const error: ScenarioRunError = {
      code: decision === ScenarioApprovalDecision.Expired ? 'approval_expired' : 'approval_denied',
      message: decision === ScenarioApprovalDecision.Expired ? 'Scenario approval expired.' : 'Scenario approval was denied.',
      retryable: false,
    };
    const next = { ...run, status: ScenarioRunStatus.Failed, updatedAt: now, finishedAt: now, error };
    this.store.save(next);
    return next;
  }

  private requireRun(runId: string): ScenarioRun {
    const run = this.store.get(runId);
    if (!run) throw new Error('[ScenarioRunService] scenario run not found');
    return run;
  }

  private requirePackage(id: ScenarioPackageId): ScenarioPackage {
    const scenario = getScenarioPackage(id);
    if (!scenario) throw new Error('[ScenarioRunService] scenario package not found');
    return scenario;
  }

  private findStepRun(runId: string, stepId: string, attempt: number): ScenarioStepRun {
    const step = this.store.getStepRuns(runId).find(item => item.stepId === stepId && item.attempt === attempt);
    if (!step) throw new Error('[ScenarioRunService] scenario step run not found');
    return step;
  }

  private findNextStep(scenario: ScenarioPackage, stepId: string, completed: ScenarioStepRun[]): ScenarioPackage['steps'][number] | undefined {
    const currentIndex = scenario.steps.findIndex(step => step.id === stepId);
    if (currentIndex < 0) return undefined;
    const completedIds = new Set(completed.filter(step => step.status === ScenarioStepRunStatus.Succeeded).map(step => step.stepId));
    return scenario.steps.slice(currentIndex + 1).find(step =>
      !completedIds.has(step.id) && (step.dependsOn ?? []).every(dependency => completedIds.has(dependency)),
    );
  }
}
