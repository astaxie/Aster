import Database from 'better-sqlite3';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, expect, test, vi } from 'vitest';

import { AsterMail, AsterMailTool } from '../../shared/asterMail/constants';
import { DSH_PROFILE_DIR_NAME, DSH_PROFILE_NAME, RetiredImPlatform } from '../../shared/dshEngine/hostConstants';
import { LegacyDesktop } from '../../shared/migration/legacyDesktop';
import { LegacyPresetModelId, ModelPresetId, modelPresetModelId } from '../../shared/modelPresets/constants';
import { OpenClawProviderId } from '../../shared/providers/constants';
import { DB_FILENAME, LEGACY_DATABASE_FILE } from '../appConstants';
import { CoworkStore } from '../coworkStore';
import { SqliteStore } from '../sqliteStore';
import { migrateLegacyDesktopData } from './legacyDesktopData';

vi.mock('@desktop', () => ({ app: { getAppPath: () => process.cwd() } }));

const directories: string[] = [];
function tempDir() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aster-upgrade-'));
  directories.push(root);
  return root;
}
afterEach(() => {
  for (const directory of directories.splice(0)) fs.rmSync(directory, { force: true, recursive: true });
});

test('desktop startup migrates a previous database and committed WAL, preserving history and connector identities', async () => {
  const seed = tempDir();
  const root = tempDir();
  const previous = path.join(root, LEGACY_DATABASE_FILE);
  const source = await SqliteStore.create(seed);
  const db = source.getDatabase();
  const provider = `${LegacyDesktop.Id}-server`;
  const originalRef = `${provider}/${LegacyPresetModelId.Balanced}`;
  const currentRef = `${OpenClawProviderId.AsterServer}/${modelPresetModelId(ModelPresetId.Balanced)}`;
  const toolFilter = { include: [AsterMailTool.GetProfile] };
  const profile = path.join(root, DSH_PROFILE_DIR_NAME, 'profiles');
  fs.mkdirSync(path.join(profile, LegacyDesktop.Id), { recursive: true });
  fs.writeFileSync(path.join(profile, LegacyDesktop.Id, 'cordis.patch.yml'), '[]');
  try {
    db.pragma('wal_autocheckpoint = 0');
    db.exec(`
      ALTER TABLE cowork_sessions ADD COLUMN dsh_agent_preset TEXT;
      CREATE TABLE ${LegacyDesktop.ShortId}_scheduled_tasks (id TEXT PRIMARY KEY, payload_json TEXT, delivery_json TEXT);
      CREATE TABLE ${LegacyDesktop.ShortId}_scheduled_task_runs (
        task_id TEXT REFERENCES ${LegacyDesktop.ShortId}_scheduled_tasks(id), delivery_channel TEXT
      );
      CREATE TABLE im_config (key TEXT PRIMARY KEY, value TEXT);
      CREATE TABLE im_session_mappings (platform TEXT);
    `);
    source.set('app_config', { model: { defaultModelProvider: provider }, providers: { [provider]: { enabled: true } } });
    source.set('model_context_windows:owner', { [LegacyPresetModelId.Balanced]: 400000 });
    db.prepare('UPDATE agents SET model = ? WHERE id = ?').run(`${OpenClawProviderId.AsterServer}/${LegacyPresetModelId.Ultimate}`, 'main');
    db.prepare(`INSERT INTO cowork_sessions (id, title, cwd, created_at, updated_at, model_override, dsh_agent_preset)
      VALUES ('s', ?, '.', 1, 2, ?, ?)`).run(originalRef, originalRef, LegacyDesktop.Id);
    db.prepare(`INSERT INTO ${LegacyDesktop.ShortId}_scheduled_tasks VALUES ('task', ?, ?)`)
      .run(JSON.stringify({ model: originalRef, message: originalRef }), JSON.stringify({ channel: LegacyDesktop.Bee }));
    db.prepare(`INSERT INTO ${LegacyDesktop.ShortId}_scheduled_task_runs VALUES ('task', ?)`).run(LegacyDesktop.Bee);
    db.prepare("INSERT INTO im_config VALUES (?, '{}'), ('settings', ?)")
      .run(LegacyDesktop.Bee, JSON.stringify({ platformAgentBindings: { [LegacyDesktop.Bee]: 'specialist' } }));
    db.prepare('INSERT INTO im_session_mappings VALUES (?)').run(LegacyDesktop.Bee);
    for (const isBuiltIn of [true, false]) {
      db.prepare(`INSERT INTO mcp_servers (id, name, description, config_json, created_at, updated_at) VALUES (?, ?, ?, ?, 1, 2)`)
        .run(String(isBuiltIn), isBuiltIn ? LegacyDesktop.Mail : 'local', LegacyDesktop.MailName,
          JSON.stringify({ isBuiltIn, registryId: LegacyDesktop.Mail, toolFilter }));
    }
    // Instantiate the normal ownership and downgrade guards before taking an interrupted-shutdown snapshot.
    new CoworkStore(db);
    fs.copyFileSync(source.getDbPath(), previous);
    fs.copyFileSync(`${source.getDbPath()}-wal`, `${previous}-wal`);
  } finally {
    source.close();
  }

  const store = await SqliteStore.create(root);
  try {
    migrateLegacyDesktopData(root);
    const upgraded = store.getDatabase();
    expect(store.getDbPath()).toBe(path.join(root, DB_FILENAME));
    expect(fs.existsSync(previous)).toBe(false);
    expect(fs.readFileSync(path.join(profile, DSH_PROFILE_NAME, 'cordis.patch.yml'), 'utf8')).toBe('[]');
    expect(store.get('app_config')).toMatchObject({ model: { defaultModelProvider: OpenClawProviderId.AsterServer } });
    expect(store.get('model_context_windows:owner')).toEqual({ [modelPresetModelId(ModelPresetId.Balanced)]: 400000 });
    expect(upgraded.prepare("SELECT model FROM agents WHERE id = 'main'").pluck().get())
      .toBe(`${OpenClawProviderId.AsterServer}/${modelPresetModelId(ModelPresetId.Ultimate)}`);
    expect(upgraded.prepare("SELECT * FROM cowork_sessions WHERE id = 's'").get()).toMatchObject({
      title: originalRef, model_override: currentRef, dsh_agent_preset: DSH_PROFILE_NAME,
    });
    expect(upgraded.prepare('SELECT * FROM aster_scheduled_tasks').get()).toMatchObject({
      payload_json: JSON.stringify({ model: currentRef, message: originalRef }),
      delivery_json: JSON.stringify({ channel: RetiredImPlatform.Bee }),
    });
    expect(upgraded.prepare('SELECT * FROM aster_scheduled_task_runs').get()).toEqual({ task_id: 'task', delivery_channel: RetiredImPlatform.Bee });
    expect(upgraded.pragma('foreign_key_check')).toEqual([]);
    expect(upgraded.prepare('SELECT platform FROM im_session_mappings').pluck().get()).toBe(RetiredImPlatform.Bee);
    expect(upgraded.prepare("SELECT value FROM im_config WHERE key = 'settings'").pluck().get())
      .toBe(JSON.stringify({ platformAgentBindings: { [RetiredImPlatform.Bee]: 'specialist' } }));
    expect(upgraded.prepare("SELECT * FROM mcp_servers WHERE id = 'true'").get()).toMatchObject({
      name: AsterMail.RegistryId, description: 'Aster Mail', config_json: JSON.stringify({ isBuiltIn: true, registryId: AsterMail.RegistryId, toolFilter }),
    });
    expect(upgraded.prepare("SELECT description FROM mcp_servers WHERE id = 'false'").pluck().get()).toBe(LegacyDesktop.MailName);
  } finally {
    store.close();
  }
});

test('conflicting tables roll back together without creating an empty current database', () => {
  const root = tempDir();
  const previous = path.join(root, LEGACY_DATABASE_FILE);
  const seed = new Database(previous);
  seed.exec(`CREATE TABLE ${LegacyDesktop.ShortId}_scheduled_tasks(id TEXT);
    CREATE TABLE ${LegacyDesktop.ShortId}_scheduled_task_runs(id TEXT);
    CREATE TABLE aster_scheduled_task_runs(id TEXT)`);
  seed.close();
  expect(() => migrateLegacyDesktopData(root)).toThrow();
  expect(fs.existsSync(path.join(root, DB_FILENAME))).toBe(false);
  const db = new Database(previous, { fileMustExist: true });
  expect(db.prepare(`SELECT * FROM ${LegacyDesktop.ShortId}_scheduled_tasks`).all()).toEqual([]);
  db.exec('DROP TABLE aster_scheduled_task_runs');
  db.close();
  migrateLegacyDesktopData(root);
  expect(fs.existsSync(path.join(root, DB_FILENAME))).toBe(true);
});
