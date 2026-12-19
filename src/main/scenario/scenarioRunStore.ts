import type Database from 'better-sqlite3';

import {
  ScenarioApprovalDecision,
  type ScenarioRun,
  type ScenarioRunApproval,
  type ScenarioRunError,
  ScenarioRunStatus,
  type ScenarioStepRun,
  ScenarioStepRunStatus,
} from '../../shared/scenario/runtime';

type ScenarioRunRow = {
  run_id: string;
  schema_version: number;
  scenario_package_id: string;
  agent_id: string;
  knowledge_base_id: string | null;
  knowledge_base_snapshot_id: string | null;
  trigger: ScenarioRun['trigger'];
  status: ScenarioRunStatus;
  current_step_id: string;
  resume_from: string;
  input_digest: string;
  session_id: string | null;
  scheduled_task_id: string | null;
  scheduled_task_run_id: string | null;
  approval_json: string | null;
  output_artifact_ids_json: string;
  started_at: number | null;
  updated_at: number;
  finished_at: number | null;
  actual_cost_credits: string | null;
  error_json: string | null;
};

type ScenarioStepRunRow = {
  run_id: string;
  step_id: string;
  attempt: number;
  status: ScenarioStepRunStatus;
  input_digest: string;
  session_id: string | null;
  media_task_id: string | null;
  artifact_ids_json: string;
  approval_id: string | null;
  approval_version: string | null;
  operation_digest: string | null;
  started_at: number | null;
  updated_at: number;
  finished_at: number | null;
  error_json: string | null;
};

export interface ScenarioRunEvent {
  eventId: string;
  runId: string;
  sequence: number;
  idempotencyKey: string;
  kind: string;
  payload: Record<string, unknown>;
  createdAt: number;
}

function parseJson<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function serializeError(error: ScenarioRunError | undefined): string | null {
  return error ? JSON.stringify(error) : null;
}

function rowToRun(row: ScenarioRunRow): ScenarioRun {
  return {
    schemaVersion: 1,
    runId: row.run_id,
    scenarioPackageId: row.scenario_package_id as ScenarioRun['scenarioPackageId'],
    agentId: row.agent_id,
    ...(row.knowledge_base_id ? { knowledgeBaseId: row.knowledge_base_id } : {}),
    ...(row.knowledge_base_snapshot_id ? { knowledgeBaseSnapshotId: row.knowledge_base_snapshot_id } : {}),
    trigger: row.trigger,
    status: row.status,
    currentStepId: row.current_step_id,
    resumeFrom: row.resume_from,
    inputDigest: row.input_digest,
    ...(row.session_id ? { sessionId: row.session_id } : {}),
    ...(row.scheduled_task_id ? { scheduledTaskId: row.scheduled_task_id } : {}),
    ...(row.scheduled_task_run_id ? { scheduledTaskRunId: row.scheduled_task_run_id } : {}),
    ...(row.approval_json ? { approval: parseJson<ScenarioRunApproval | undefined>(row.approval_json, undefined) } : {}),
    outputArtifactIds: parseJson<string[]>(row.output_artifact_ids_json, []),
    startedAt: row.started_at,
    updatedAt: row.updated_at,
    finishedAt: row.finished_at,
    actualCostCredits: row.actual_cost_credits,
    ...(row.error_json ? { error: parseJson<ScenarioRunError | undefined>(row.error_json, undefined) } : {}),
  };
}

function rowToStepRun(row: ScenarioStepRunRow): ScenarioStepRun {
  return {
    runId: row.run_id,
    stepId: row.step_id,
    attempt: row.attempt,
    status: row.status,
    inputDigest: row.input_digest,
    ...(row.session_id ? { sessionId: row.session_id } : {}),
    ...(row.media_task_id ? { mediaTaskId: row.media_task_id } : {}),
    artifactIds: parseJson<string[]>(row.artifact_ids_json, []),
    ...(row.approval_id ? { approvalId: row.approval_id } : {}),
    ...(row.approval_version ? { approvalVersion: row.approval_version } : {}),
    ...(row.operation_digest ? { operationDigest: row.operation_digest } : {}),
    startedAt: row.started_at,
    updatedAt: row.updated_at,
    finishedAt: row.finished_at,
    ...(row.error_json ? { error: parseJson<ScenarioRunError | undefined>(row.error_json, undefined) } : {}),
  };
}

export class ScenarioRunStore {
  constructor(private readonly db: Database.Database) {
    this.ensureTables();
  }

  private ensureTables(): void {
    this.db.exec([
      'CREATE TABLE IF NOT EXISTS scenario_runs (',
      '  run_id TEXT PRIMARY KEY, schema_version INTEGER NOT NULL, scenario_package_id TEXT NOT NULL,',
      '  agent_id TEXT NOT NULL, knowledge_base_id TEXT, knowledge_base_snapshot_id TEXT,',
      '  trigger TEXT NOT NULL, status TEXT NOT NULL, current_step_id TEXT NOT NULL, resume_from TEXT NOT NULL,',
      '  input_digest TEXT NOT NULL, session_id TEXT, scheduled_task_id TEXT, scheduled_task_run_id TEXT,',
      '  approval_json TEXT, output_artifact_ids_json TEXT NOT NULL, started_at INTEGER, updated_at INTEGER NOT NULL,',
      '  finished_at INTEGER, actual_cost_credits TEXT, error_json TEXT',
      ');',
      'CREATE INDEX IF NOT EXISTS idx_scenario_runs_agent_status_updated ON scenario_runs(agent_id, status, updated_at);',
      'CREATE INDEX IF NOT EXISTS idx_scenario_runs_scheduled_task ON scenario_runs(scheduled_task_id);',
      'CREATE TABLE IF NOT EXISTS scenario_step_runs (',
      '  run_id TEXT NOT NULL, step_id TEXT NOT NULL, attempt INTEGER NOT NULL, status TEXT NOT NULL, input_digest TEXT NOT NULL,',
      '  session_id TEXT, media_task_id TEXT, artifact_ids_json TEXT NOT NULL, approval_id TEXT, approval_version TEXT,',
      '  operation_digest TEXT, started_at INTEGER, updated_at INTEGER NOT NULL, finished_at INTEGER, error_json TEXT,',
      '  PRIMARY KEY (run_id, step_id, attempt), FOREIGN KEY (run_id) REFERENCES scenario_runs(run_id) ON DELETE CASCADE',
      ');',
      'CREATE INDEX IF NOT EXISTS idx_scenario_step_runs_run_updated ON scenario_step_runs(run_id, updated_at);',
      'CREATE TABLE IF NOT EXISTS scenario_run_events (',
      '  event_id TEXT PRIMARY KEY, run_id TEXT NOT NULL, sequence INTEGER NOT NULL, idempotency_key TEXT NOT NULL UNIQUE,',
      '  kind TEXT NOT NULL, payload_json TEXT NOT NULL, created_at INTEGER NOT NULL,',
      '  FOREIGN KEY (run_id) REFERENCES scenario_runs(run_id) ON DELETE CASCADE',
      ');',
      'CREATE UNIQUE INDEX IF NOT EXISTS idx_scenario_run_events_sequence ON scenario_run_events(run_id, sequence);',
    ].join('\n'));
  }

  create(run: ScenarioRun): ScenarioRun {
    const insert = this.db.prepare([
      'INSERT OR IGNORE INTO scenario_runs (',
      '  run_id, schema_version, scenario_package_id, agent_id, knowledge_base_id, knowledge_base_snapshot_id,',
      '  trigger, status, current_step_id, resume_from, input_digest, session_id, scheduled_task_id, scheduled_task_run_id,',
      '  approval_json, output_artifact_ids_json, started_at, updated_at, finished_at, actual_cost_credits, error_json',
      ') VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ].join('\n'));
    insert.run(
      run.runId, run.schemaVersion, run.scenarioPackageId, run.agentId,
      run.knowledgeBaseId ?? null, run.knowledgeBaseSnapshotId ?? null,
      run.trigger, run.status, run.currentStepId, run.resumeFrom, run.inputDigest,
      run.sessionId ?? null, run.scheduledTaskId ?? null, run.scheduledTaskRunId ?? null,
      run.approval ? JSON.stringify(run.approval) : null, JSON.stringify(run.outputArtifactIds),
      run.startedAt, run.updatedAt, run.finishedAt, run.actualCostCredits ?? null, serializeError(run.error),
    );
    const stored = this.get(run.runId);
    if (!stored) throw new Error('[ScenarioRunStore] failed to create run');
    if (stored.inputDigest !== run.inputDigest || stored.scenarioPackageId !== run.scenarioPackageId) {
      throw new Error('[ScenarioRunStore] run id already belongs to another input');
    }
    return stored;
  }

  get(runId: string): ScenarioRun | undefined {
    const row = this.db.prepare('SELECT * FROM scenario_runs WHERE run_id = ?').get(runId) as ScenarioRunRow | undefined;
    return row ? rowToRun(row) : undefined;
  }

  save(run: ScenarioRun): void {
    const result = this.db.prepare([
      'UPDATE scenario_runs SET knowledge_base_id = ?, knowledge_base_snapshot_id = ?, trigger = ?, status = ?,',
      'current_step_id = ?, resume_from = ?, session_id = ?, scheduled_task_id = ?, scheduled_task_run_id = ?,',
      'approval_json = ?, output_artifact_ids_json = ?, started_at = ?, updated_at = ?, finished_at = ?,',
      'actual_cost_credits = ?, error_json = ? WHERE run_id = ? AND input_digest = ?',
    ].join('\n')).run(
      run.knowledgeBaseId ?? null, run.knowledgeBaseSnapshotId ?? null, run.trigger, run.status,
      run.currentStepId, run.resumeFrom, run.sessionId ?? null, run.scheduledTaskId ?? null,
      run.scheduledTaskRunId ?? null, run.approval ? JSON.stringify(run.approval) : null,
      JSON.stringify(run.outputArtifactIds), run.startedAt, run.updatedAt, run.finishedAt,
      run.actualCostCredits ?? null, serializeError(run.error), run.runId, run.inputDigest,
    );
    if (result.changes !== 1) throw new Error('[ScenarioRunStore] run was not updated');
  }

  getStepRuns(runId: string): ScenarioStepRun[] {
    const rows = this.db.prepare('SELECT * FROM scenario_step_runs WHERE run_id = ? ORDER BY step_id, attempt').all(runId) as ScenarioStepRunRow[];
    return rows.map(rowToStepRun);
  }

  saveStep(step: ScenarioStepRun): void {
    this.db.prepare([
      'INSERT INTO scenario_step_runs (run_id, step_id, attempt, status, input_digest, session_id, media_task_id,',
      'artifact_ids_json, approval_id, approval_version, operation_digest, started_at, updated_at, finished_at, error_json)',
      'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      'ON CONFLICT(run_id, step_id, attempt) DO UPDATE SET status = excluded.status, input_digest = excluded.input_digest,',
      'session_id = excluded.session_id, media_task_id = excluded.media_task_id, artifact_ids_json = excluded.artifact_ids_json,',
      'approval_id = excluded.approval_id, approval_version = excluded.approval_version, operation_digest = excluded.operation_digest,',
      'started_at = excluded.started_at, updated_at = excluded.updated_at, finished_at = excluded.finished_at, error_json = excluded.error_json',
    ].join('\n')).run(
      step.runId, step.stepId, step.attempt, step.status, step.inputDigest, step.sessionId ?? null,
      step.mediaTaskId ?? null, JSON.stringify(step.artifactIds), step.approvalId ?? null,
      step.approvalVersion ?? null, step.operationDigest ?? null, step.startedAt, step.updatedAt,
      step.finishedAt, serializeError(step.error),
    );
  }

  resolveApproval(
    runId: string,
    stepId: string,
    approvalVersion: string,
    decision: Exclude<ScenarioApprovalDecision, typeof ScenarioApprovalDecision.Pending>,
    submissionId: string,
    resolvedAt: number,
  ): boolean {
    return this.db.transaction(() => {
      const run = this.get(runId);
      const approval = run?.approval;
      if (!run || !approval || approval.stepId !== stepId || approval.approvalVersion !== approvalVersion) return false;
      if (approval.decision !== ScenarioApprovalDecision.Pending) return approval.submissionId === submissionId;
      const nextApproval: ScenarioRunApproval = { ...approval, decision, resolvedAt, submissionId };
      this.save({ ...run, approval: nextApproval, updatedAt: resolvedAt });
      return true;
    })();
  }

  recoverRunning(now: number): number {
    const error: ScenarioRunError = {
      code: 'interrupted_after_restart',
      message: 'The desktop service restarted while this scenario step was running.',
      retryable: true,
    };
    return this.db.transaction(() => {
      const stepResult = this.db.prepare([
        'UPDATE scenario_step_runs SET status = ?, finished_at = ?, updated_at = ?, error_json = ?',
        'WHERE status = ?',
      ].join('\n')).run(ScenarioStepRunStatus.Failed, now, now, JSON.stringify(error), ScenarioStepRunStatus.Running);
      this.db.prepare([
        'UPDATE scenario_runs SET status = ?, updated_at = ?, error_json = ?',
        'WHERE status = ?',
      ].join('\n')).run(ScenarioRunStatus.Queued, now, JSON.stringify(error), ScenarioRunStatus.Running);
      return Number(stepResult.changes);
    })();
  }

  appendEvent(event: ScenarioRunEvent): boolean {
    const result = this.db.prepare([
      'INSERT OR IGNORE INTO scenario_run_events',
      '(event_id, run_id, sequence, idempotency_key, kind, payload_json, created_at)',
      'VALUES (?, ?, ?, ?, ?, ?, ?)',
    ].join(' ')).run(
      event.eventId, event.runId, event.sequence, event.idempotencyKey, event.kind,
      JSON.stringify(event.payload), event.createdAt,
    );
    return result.changes === 1;
  }
}
