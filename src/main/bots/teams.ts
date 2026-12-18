import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { app } from '@desktop';

import type { BotTeamTemplate, BotTeamText, InstalledBotMember, InstalledBotTeam } from '../../shared/bots/teams';
import type { DshTypertClient } from '../libs/dsh/dshTypertClient';
import { MarketplaceCatalog, readCatalogText } from '../marketplace/localCatalog';
import type { SqliteStore } from '../sqliteStore';

export const BotRpc = {
  Call: 'dsBot/call',
  State: 'state',
  CreateBot: 'create-bot',
  CreateRoom: 'create-room',
} as const;

type Client = Pick<DshTypertClient, 'call'>;
type TeamStore = Pick<SqliteStore, 'get' | 'set'>;

interface Bot {
  id: string;
  name: string;
  instructions?: string;
  private?: boolean;
}

interface Room {
  id: string;
  name: string;
  members: string[];
}

interface Roster {
  bots: Bot[];
  rooms: Room[];
}

interface Installation {
  roomId?: string;
  bots: Record<string, string>;
  pendingBot?: { memberId: string; name: string; language: keyof BotTeamText };
  pendingRoomName?: string;
}

type BotEndpoint = Exclude<typeof BotRpc[keyof typeof BotRpc], typeof BotRpc.Call>;

async function callBot<T>(client: Client, endpoint: BotEndpoint, payload: Record<string, unknown>): Promise<T> {
  const response = await client.call<{ ok: boolean; value?: T; error?: { message?: string } }>(
    BotRpc.Call, { endpoint, payload }, AbortSignal.timeout(30000),
  );
  if (response?.ok !== true || !response.value) {
    throw new Error(response?.error?.message || `DS-Bot ${endpoint} failed`);
  }
  return response.value;
}

async function readRoster(client: Client, locale?: keyof BotTeamText): Promise<Roster> {
  const state = await callBot<Roster>(client, BotRpc.State, { avatars: 'ref', locale });
  if (!Array.isArray(state.bots) || !Array.isArray(state.rooms)) throw new Error('Invalid DS-Bot roster');
  return state;
}

function installationKey(id: string): string {
  return `bot_team_installation:${id}`;
}

async function readTeams(): Promise<BotTeamTemplate[]> {
  const catalog = JSON.parse(await readCatalogText(MarketplaceCatalog.Teams));
  if (!Array.isArray(catalog?.teams)) throw new Error('Invalid local team catalog');
  return catalog.teams;
}

function readInstallation(store: TeamStore, id: string): Installation {
  const record = store.get<Installation>(installationKey(id));
  return record?.bots ? { ...record, bots: { ...record.bots } } : { bots: {} };
}

function asInstalled(templateId: string, room: Room): InstalledBotTeam {
  return { templateId, roomId: room.id, name: room.name, memberIds: room.members };
}

function availableName(base: string, items: { name: string }[]): string {
  const names = new Set(items.map(item => item.name.toLowerCase()));
  let candidate = base;
  for (let suffix = 2; names.has(candidate.toLowerCase()); suffix++) candidate = `${base} ${suffix}`;
  return candidate;
}

// Recover a lost create response only when both the intended name and the
// instructions match. Never adopt a private Bot or an unrelated namesake.
function reconcile(template: BotTeamTemplate, record: Installation, { bots, rooms }: Roster): boolean {
  let changed = false;
  const pending = record.pendingBot;
  if (pending) {
    const member = template.members.find(item => item.id === pending.memberId);
    const bot = member && bots.find(item => !item.private && item.name === pending.name
      && item.instructions === member.instructions[pending.language].trim());
    if (bot) {
      record.bots[pending.memberId] = bot.id;
      delete record.pendingBot;
      changed = true;
    }
  }
  if (record.pendingRoomName) {
    const members = template.members.map(member => record.bots[member.id]);
    const room = rooms.find(item => item.name === record.pendingRoomName
      && item.members.length === members.length && members.every(id => item.members.includes(id)));
    if (room) {
      record.roomId = room.id;
      delete record.pendingRoomName;
      changed = true;
    }
  }
  return changed;
}

/** DS-Bot owns the live roster. Aster stores template associations and installation checkpoints. */
export class BotTeamManager {
  private pending = Promise.resolve();

  constructor(private readonly getClient: () => Client | Promise<Client>, private readonly getStore: () => TeamStore) {}

  // Single members and whole groups share a checkpoint and the same name space.
  // Queue reads as well so reopening the marketplace sees the completed install.
  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.pending.then(operation);
    this.pending = result.then((): void => undefined, (): void => undefined);
    return result;
  }

  list(): Promise<InstalledBotTeam[]> {
    return this.enqueue(async () => {
      const store = this.getStore();
      const templates = await readTeams();
      // The state RPC also bootstraps a Main Bot on a fresh profile.
      const records = templates.map(template => ({ template, record: readInstallation(store, template.id) }))
        .filter(({ record }) => record.roomId || record.pendingRoomName);
      if (!records.length) return [];
      const roster = await readRoster(await this.getClient());
      const installed: InstalledBotTeam[] = [];
      for (const { template, record } of records) {
        if (reconcile(template, record, roster)) store.set(installationKey(template.id), record);
        const room = roster.rooms.find(item => item.id === record.roomId);
        if (room) installed.push(asInstalled(template.id, room));
      }
      return installed;
    });
  }

  listMembers(): Promise<InstalledBotMember[]> {
    return this.enqueue(async () => {
      const store = this.getStore();
      const templates = await readTeams();
      const records = templates.map(template => ({ template, record: readInstallation(store, template.id) }))
        .filter(({ template, record }) => record.pendingBot || template.members.some(member => record.bots[member.id]));
      if (!records.length) return [];
      const roster = await readRoster(await this.getClient());
      const live = new Set(roster.bots.filter(bot => !bot.private).map(bot => bot.id));
      const installed: InstalledBotMember[] = [];
      for (const { template, record } of records) {
        if (reconcile(template, record, roster)) store.set(installationKey(template.id), record);
        for (const member of template.members) {
          const botId = record.bots[member.id];
          if (live.has(botId)) installed.push({ templateId: template.id, memberId: member.id, botId });
        }
      }
      return installed;
    });
  }

  install(templateId: string, language: keyof BotTeamText = 'zh'): Promise<InstalledBotTeam> {
    return this.enqueue(() => this.create(templateId, language));
  }

  installMember(templateId: string, memberId: string, language: keyof BotTeamText = 'zh'): Promise<InstalledBotMember> {
    return this.enqueue(() => this.create(templateId, language, memberId));
  }

  private create(templateId: string, language: keyof BotTeamText): Promise<InstalledBotTeam>;
  private create(templateId: string, language: keyof BotTeamText, memberId: string): Promise<InstalledBotMember>;
  private async create(
    templateId: string, language: keyof BotTeamText, memberId?: string,
  ): Promise<InstalledBotTeam | InstalledBotMember> {
    const template = (await readTeams()).find(item => item.id === templateId);
    if (!template) throw new Error('Unknown team template');
    const members = memberId === undefined ? template.members : template.members.filter(member => member.id === memberId);
    if (!members.length) throw new Error('Unknown team member');
    const client = await this.getClient();
    const store = this.getStore();
    const roster = await readRoster(client, language);
    const { bots, rooms } = roster;
    const record = readInstallation(store, template.id);
    const save = () => store.set(installationKey(template.id), record);
    if (reconcile(template, record, roster)) save();
    const existing = rooms.find(room => room.id === record.roomId);
    if (memberId === undefined && existing) return asInstalled(template.id, existing);

    const ids: string[] = [];
    for (const member of members) {
      let bot = bots.find(item => item.id === record.bots[member.id] && !item.private);
      if (!bot) {
        const name = availableName(member.name[language], bots);
        if (!/^marketplace\/experts\/[\w-]+\.webp$/.test(member.icon)) throw new Error('Invalid team member icon');
        const icon = path.join(app.getAppPath(), app.isPackaged ? 'dist' : 'public', member.icon);
        const image = await readFile(icon, 'base64');
        record.pendingBot = { memberId: member.id, name, language };
        save();
        bot = await callBot<Bot>(client, BotRpc.CreateBot, {
          name,
          role: member.name[language],
          instructions: member.instructions[language],
          avatar: { image: `data:image/webp;base64,${image}` },
        });
        if (!bot.id || bot.private) throw new Error('Invalid DS-Bot member');
        record.bots[member.id] = bot.id;
        delete record.pendingBot;
        save();
        bots.push(bot);
      }
      ids.push(bot.id);
    }
    if (memberId !== undefined) return { templateId, memberId, botId: ids[0] };

    // Persist the intended name before dispatch so a timeout after a successful
    // create can be reconciled on retry, even after switching languages.
    record.pendingRoomName = availableName(template.name[language], rooms);
    save();
    const room = await callBot<Room>(client, BotRpc.CreateRoom, {
      name: record.pendingRoomName, members: ids, admin: ids[0], greet: false,
    });
    if (!room.id || !Array.isArray(room.members) || !ids.every(id => room.members.includes(id))) {
      throw new Error('Incomplete DS-Bot group');
    }
    record.roomId = room.id;
    delete record.pendingRoomName;
    save();
    return asInstalled(template.id, room);
  }
}
