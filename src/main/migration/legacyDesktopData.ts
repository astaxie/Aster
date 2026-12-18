import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

import { AgentId } from '../../shared/agent/constants';
import { AsterMail } from '../../shared/asterMail/constants';
import { asterMailTranslations } from '../../shared/asterMail/copy';
import {
  DEFAULT_DSH_AGENT_PRESET_ID,
  DSH_PROFILE_DIR_NAME,
  DSH_PROFILE_NAME,
  RetiredImPlatform,
} from '../../shared/dshEngine/hostConstants';
import { LegacyDesktop } from '../../shared/migration/legacyDesktop';
import { upgradeDesktopModelRef } from '../../shared/migration/legacyModel';
import { LEGACY_DESKTOP_PROVIDERS, OpenClawProviderId } from '../../shared/providers/constants';
import { CoreSkillId } from '../../shared/skills/constants';
import { APP_NAME, DB_FILENAME, LEGACY_DATABASE_FILE } from '../appConstants';
import { getSqliteTableColumns, sqliteTableExists } from '../libs/dataMigration/sqliteMigrationSnapshot';
import { TrustedWriteContext, withTrustedMigrationWrite } from './remoteWriteContext';

const previousImageSkill = `${LegacyDesktop.Id}-image-processing`;

function renameKey(record: Record<string, unknown> | undefined, from: string, to: string) {
  if (!record || typeof record !== 'object' || !Object.hasOwn(record, from) || Object.hasOwn(record, to)) return;
  record[to] = record[from];
  delete record[from];
}

function migrateSettings(db: Database.Database) {
  if (sqliteTableExists(db, 'kv')) {
    const value = db.prepare("SELECT value FROM kv WHERE key = 'app_config' AND json_valid(value)").pluck().get();
    if (typeof value === 'string') {
      const config = JSON.parse(value);
      for (const [previous, current] of LEGACY_DESKTOP_PROVIDERS) {
        renameKey(config?.providers, previous, current);
        if (config?.model?.defaultModelProvider === previous) config.model.defaultModelProvider = current;
      }
      const provider = config?.model?.defaultModelProvider;
      if ((!provider || provider === OpenClawProviderId.AsterServer || provider === OpenClawProviderId.Aster)
        && typeof config?.model?.defaultModel === 'string') {
        config.model.defaultModel = upgradeDesktopModelRef(config.model.defaultModel);
      }
      db.prepare("UPDATE kv SET value = ? WHERE key = 'app_config'").run(JSON.stringify(config));
    }
    const windows = db.prepare("SELECT key, value FROM kv WHERE key GLOB 'model_context_windows:*' AND json_valid(value)")
      .all() as { key: string; value: string }[];
    for (const row of windows) {
      const preferences = JSON.parse(row.value);
      for (const key of Object.keys(preferences ?? {})) renameKey(preferences, key, upgradeDesktopModelRef(key));
      db.prepare('UPDATE kv SET value = ? WHERE key = ?').run(JSON.stringify(preferences), row.key);
    }
    db.prepare(`UPDATE kv SET value = replace(value, ?, ?) WHERE key = 'skills_state'`)
      .run(JSON.stringify(previousImageSkill), JSON.stringify(CoreSkillId.ImageProcessing));
  }

  if (sqliteTableExists(db, 'im_config')) {
    db.prepare('UPDATE OR IGNORE im_config SET key = ? WHERE key = ?').run(RetiredImPlatform.Bee, LegacyDesktop.Bee);
    const value = db.prepare("SELECT value FROM im_config WHERE key = 'settings' AND json_valid(value)").pluck().get();
    if (typeof value === 'string') {
      const settings = JSON.parse(value);
      renameKey(settings?.platformAgentBindings, LegacyDesktop.Bee, RetiredImPlatform.Bee);
      db.prepare("UPDATE im_config SET value = ? WHERE key = 'settings'").run(JSON.stringify(settings));
    }
  }
  if (sqliteTableExists(db, 'im_session_mappings')) {
    db.prepare('UPDATE OR IGNORE im_session_mappings SET platform = ? WHERE platform = ?')
      .run(RetiredImPlatform.Bee, LegacyDesktop.Bee);
  }
  if (getSqliteTableColumns(db, 'mcp_servers').includes('config_json')) {
    // OAuth credentials are linked by server ID. Keep the ID, token and remote tool filter intact.
    db.prepare(`
      UPDATE mcp_servers SET config_json = json_set(config_json, '$.registryId', @registry),
        name = CASE WHEN name = @oldRegistry AND NOT EXISTS (SELECT 1 FROM mcp_servers WHERE name = @registry)
          THEN @registry ELSE name END,
        description = CASE WHEN description = @oldName THEN @name ELSE description END
      WHERE json_valid(config_json) AND json_type(config_json, '$.isBuiltIn') = 'true'
        AND json_extract(config_json, '$.registryId') = @oldRegistry
    `).run({ registry: AsterMail.RegistryId, name: asterMailTranslations.en.asterMailName,
      oldRegistry: LegacyDesktop.Mail, oldName: LegacyDesktop.MailName });
  }
}

function migrateSessions(db: Database.Database) {
  for (const [table, model, skills] of [
    ['cowork_sessions', 'model_override', 'active_skill_ids'],
    ['agents', 'model', 'skill_ids'],
  ]) {
    const columns = getSqliteTableColumns(db, table);
    if (columns.includes(model)) {
      db.exec(`UPDATE ${table} SET ${model} = aster_upgrade_model(${model}) WHERE ${model} <> aster_upgrade_model(${model})`);
    }
    if (columns.includes(skills)) {
      db.prepare(`UPDATE ${table} SET ${skills} = replace(${skills}, ?, ?) WHERE instr(${skills}, ?) > 0`)
        .run(JSON.stringify(previousImageSkill), JSON.stringify(CoreSkillId.ImageProcessing), previousImageSkill);
    }
    if (columns.includes('dsh_agent_preset')) {
      db.prepare('UPDATE cowork_sessions SET dsh_agent_preset = ? WHERE dsh_agent_preset = ?')
        .run(DEFAULT_DSH_AGENT_PRESET_ID, LegacyDesktop.Id);
    }
  }
  if (getSqliteTableColumns(db, 'agents').includes('name')) {
    db.prepare('UPDATE agents SET name = ? WHERE id = ? AND name = ?').run(APP_NAME, AgentId.Main, LegacyDesktop.Name);
  }
}

function migrateScheduledTasks(db: Database.Database) {
  for (const suffix of ['scheduled_tasks', 'scheduled_task_runs']) {
    const table = `${LegacyDesktop.ShortId}_${suffix}`;
    if (sqliteTableExists(db, table)) db.exec(`ALTER TABLE ${table} RENAME TO aster_${suffix}`);
  }
  db.exec(`DROP INDEX IF EXISTS idx_${LegacyDesktop.ShortId}_scheduled_runs_task_started`);
  for (const [table, column, field] of [
    ['aster_scheduled_tasks', 'delivery_json', 'channel'],
    ['scheduled_task_meta', 'origin', 'platform'],
    ['scheduled_task_meta', 'binding', 'platform'],
  ]) {
    if (getSqliteTableColumns(db, table).includes(column)) {
      db.prepare(`UPDATE ${table} SET ${column} = json_set(${column}, '$.${field}', ?)
        WHERE json_valid(${column}) AND json_extract(${column}, '$.${field}') = ?`)
        .run(RetiredImPlatform.Bee, LegacyDesktop.Bee);
    }
  }
  if (getSqliteTableColumns(db, 'aster_scheduled_task_runs').includes('delivery_channel')) {
    db.prepare('UPDATE aster_scheduled_task_runs SET delivery_channel = ? WHERE delivery_channel = ?')
      .run(RetiredImPlatform.Bee, LegacyDesktop.Bee);
  }
  if (getSqliteTableColumns(db, 'aster_scheduled_tasks').includes('payload_json')) {
    db.exec(`UPDATE aster_scheduled_tasks
      SET payload_json = json_set(payload_json, '$.model', aster_upgrade_model(json_extract(payload_json, '$.model')))
      WHERE json_valid(payload_json) AND json_extract(payload_json, '$.model') <> aster_upgrade_model(json_extract(payload_json, '$.model'))`);
  }
}

export function migrateLegacyProfile(userDataDir: string): void {
  const profiles = path.join(userDataDir, DSH_PROFILE_DIR_NAME, 'profiles');
  const previous = path.join(profiles, LegacyDesktop.Id);
  const current = path.join(profiles, DSH_PROFILE_NAME);
  if (fs.existsSync(previous) && !fs.existsSync(current)) fs.renameSync(previous, current);
}

/** Called under the desktop instance lock, or on a private restore staging directory. */
export function migrateLegacyDesktopData(userDataDir: string): void {
  migrateLegacyProfile(userDataDir);
  const previous = path.join(userDataDir, LEGACY_DATABASE_FILE);
  const current = path.join(userDataDir, DB_FILENAME);
  if (!fs.existsSync(previous) || fs.existsSync(current)) return;

  // A failed migration must never let startup create a second, empty desktop database.
  const db = new Database(previous, { fileMustExist: true });
  try {
    db.pragma('locking_mode = EXCLUSIVE');
    db.function('aster_upgrade_model', value => typeof value === 'string' ? upgradeDesktopModelRef(value) : value);
    db.transaction(() => {
      migrateScheduledTasks(db);
      migrateSettings(db);
      withTrustedMigrationWrite(db, TrustedWriteContext.Session, () =>
        withTrustedMigrationWrite(db, TrustedWriteContext.Agent, () => migrateSessions(db)));
    }).exclusive();
    if (db.pragma('wal_checkpoint(TRUNCATE)', { simple: true }) !== 0) {
      throw new Error('Could not checkpoint the previous desktop database');
    }
  } finally {
    db.close();
  }
  // This rename is the completion marker. A crash beforehand safely retries the transaction.
  fs.renameSync(previous, current);
}
