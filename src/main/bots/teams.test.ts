import { describe, expect, test, vi } from 'vitest';

import { teams as BOT_TEAMS } from '../../../resources/marketplace/teams.json';
import { BotRpc, BotTeamManager } from './teams';

vi.mock('@desktop', () => ({ app: { getAppPath: () => process.cwd(), isPackaged: false } }));

interface Bot { id: string; name: string; instructions?: string; private?: boolean }
interface Room { id: string; name: string; members: string[] }

function fixture(lostResponses: string[] = []) {
  const bots: Bot[] = [];
  const rooms: Room[] = [];
  const values = new Map<string, unknown>();
  const store = {
    get: <T>(key: string) => structuredClone(values.get(key)) as T | undefined,
    set: (key: string, value: unknown) => { values.set(key, structuredClone(value)); },
  };
  let serial = 0;
  const api = {
    async call<T>(method: string, args: Record<string, unknown> = {}): Promise<T> {
      expect(method).toBe(BotRpc.Call);
      const { endpoint, payload } = args as { endpoint: string; payload: Bot & Room & { avatar: { image: string } } };
      let value: unknown;
      switch (endpoint) {
        case BotRpc.State:
          value = { bots, rooms };
          break;
        case BotRpc.CreateBot: {
          expect(payload.avatar.image).toMatch(/^data:image\/webp;base64,UklGR/u);
          const bot = { id: `bot-${++serial}`, name: payload.name, instructions: payload.instructions };
          bots.push(bot);
          value = bot;
          break;
        }
        case BotRpc.CreateRoom: {
          expect(payload).toMatchObject({ admin: payload.members[0], greet: false });
          const room = { id: `room-${++serial}`, name: payload.name, members: payload.members };
          rooms.push(room);
          value = room;
          break;
        }
        default: throw new Error(`Unexpected endpoint ${endpoint}`);
      }
      if (lostResponses[0] === endpoint) {
        lostResponses.shift();
        throw new Error('Lost response');
      }
      return structuredClone({ ok: true, value }) as T;
    },
  };
  return { bots, rooms, restart: () => new BotTeamManager(() => api, () => store) };
}

describe('BotTeamManager', () => {
  test('installs just the selected member and reuses it after a rename and a language change', async () => {
    const { bots, rooms, restart } = fixture();
    const template = BOT_TEAMS[0];
    const member = template.members[1];
    const manager = restart();
    const installing = manager.installMember(template.id, member.id, 'en');
    const reopened = manager.listMembers();
    const installed = await installing;
    expect(await reopened).toEqual([installed]);
    expect(installed).toEqual({ templateId: template.id, memberId: member.id, botId: bots[0].id });
    expect(bots).toEqual([{ id: installed.botId, name: member.name.en, instructions: member.instructions.en }]);
    expect(rooms).toEqual([]);
    expect(await manager.list()).toEqual([]);
    bots[0].name = 'Renamed';
    expect(await restart().installMember(template.id, member.id, 'zh')).toEqual(installed);
    expect(bots).toHaveLength(1);
  });

  test('serializes individual and group requests and preserves each member association', async () => {
    const { bots, rooms, restart } = fixture();
    const template = BOT_TEAMS[0];
    const [lead, reviewer] = template.members;
    const manager = restart();
    const [first, duplicate, team, after] = await Promise.all([
      manager.installMember(template.id, reviewer.id),
      manager.installMember(template.id, reviewer.id, 'en'),
      manager.install(template.id),
      manager.installMember(template.id, lead.id),
    ]);
    expect(duplicate).toEqual(first);
    expect(team.memberIds[1]).toBe(first.botId);
    expect(team.memberIds[0]).toBe(after.botId);
    expect(rooms).toHaveLength(1);
    expect(bots).toHaveLength(template.members.length);
    expect(await restart().listMembers()).toEqual(template.members.map((member, index) => ({
      templateId: template.id, memberId: member.id, botId: team.memberIds[index],
    })));
  });

  test('recovers a lost member response on status lookup and reuses it for the group', async () => {
    const { bots, rooms, restart } = fixture([BotRpc.CreateBot, BotRpc.CreateRoom]);
    const template = BOT_TEAMS[0];
    const member = template.members[1];
    await expect(restart().installMember(template.id, member.id, 'zh')).rejects.toThrow('Lost response');
    const manager = restart();
    const recovered = { templateId: template.id, memberId: member.id, botId: bots[0].id };
    expect(await manager.listMembers()).toEqual([recovered]);
    await expect(manager.install(template.id, 'en')).rejects.toThrow('Lost response');
    expect(await manager.installMember(template.id, member.id, 'en')).toEqual(recovered);
    expect((await manager.list())[0].roomId).toBe(rooms[0].id);
    expect((await manager.install(template.id)).memberIds[1]).toBe(recovered.botId);
    expect(rooms).toHaveLength(1);
    expect(bots).toHaveLength(template.members.length);
  });

  test('does not adopt a private or unrelated namesake after an interrupted member install', async () => {
    const { bots, rooms, restart } = fixture([BotRpc.CreateBot]);
    const template = BOT_TEAMS[0];
    const member = template.members[0];
    const manager = restart();
    await expect(manager.installMember(template.id, member.id)).rejects.toThrow('Lost response');
    bots[0].private = true;
    expect(await manager.listMembers()).toEqual([]);
    const replacement = await manager.installMember(template.id, member.id);
    expect(replacement.botId).not.toBe(bots[0].id);
    expect(bots[1].name).not.toBe(bots[0].name);
    bots[1].private = true;
    expect(await manager.listMembers()).toEqual([]);
    bots.splice(0, 2, { id: 'different', name: member.name.zh, instructions: 'Different instructions' });
    const reinstalled = await manager.installMember(template.id, member.id);
    expect(reinstalled.botId).not.toBe('different');
    expect(reinstalled.botId).not.toBe(replacement.botId);
    expect(await manager.listMembers()).toEqual([reinstalled]);
    expect(rooms).toEqual([]);
  });

  test('recovers a pending member before installing a different one and handles later deletion', async () => {
    const { bots, restart } = fixture([BotRpc.CreateBot]);
    const template = BOT_TEAMS[0];
    const [first, second] = template.members;
    const manager = restart();
    await expect(manager.installMember(template.id, first.id)).rejects.toThrow('Lost response');
    const other = await manager.installMember(template.id, second.id);
    const original = await restart().installMember(template.id, first.id);
    expect(bots).toHaveLength(2);
    expect(original.botId).toBe(bots[0].id);
    bots.shift();
    expect(await manager.listMembers()).toEqual([other]);
    const replacement = await manager.installMember(template.id, first.id);
    expect(replacement.botId).not.toBe(original.botId);
    expect(await manager.listMembers()).toEqual([replacement, other]);
  });

  test('returns the new group when the marketplace reopens during installation', async () => {
    const manager = fixture().restart();
    const installing = manager.install(BOT_TEAMS[0].id);
    const reopened = manager.list();
    expect(await reopened).toEqual([await installing]);
  });

  test('recovers a persisted bot and room after lost responses across restarts and locale changes', async () => {
    const { bots, rooms, restart } = fixture([BotRpc.CreateBot, BotRpc.CreateRoom]);
    const template = BOT_TEAMS[0];
    await expect(restart().install(template.id, 'zh')).rejects.toThrow('Lost response');
    expect(bots).toHaveLength(1);
    await expect(restart().install(template.id, 'zh')).rejects.toThrow('Lost response');
    const installed = await restart().install(template.id, 'en');
    expect(rooms).toHaveLength(1);
    expect(bots).toHaveLength(template.members.length);
    expect(installed).toMatchObject({ name: template.name.zh, memberIds: bots.map(bot => bot.id) });
    rooms[0].name = 'Renamed';
    rooms[0].members.pop();
    expect(await restart().list()).toEqual([{ ...installed, name: 'Renamed', memberIds: rooms[0].members }]);
    expect((await restart().install(template.id, 'en')).roomId).toBe(installed.roomId);
  });

  test.each(BOT_TEAMS)('coalesces concurrent installs of $id and recreates deleted rooms', async template => {
    const { bots, rooms, restart } = fixture();
    const manager = restart();
    const [first, second] = await Promise.all([manager.install(template.id, 'en'), manager.install(template.id, 'en')]);
    expect(second).toEqual(first);
    expect(rooms).toHaveLength(1);
    expect(bots.map(bot => bot.instructions)).toEqual(template.members.map(member => member.instructions.en));
    rooms.splice(0, 1);
    expect(await manager.list()).toEqual([]);
    const replacement = await manager.install(template.id, 'en');
    expect(replacement.roomId).not.toBe(first.roomId);
    expect(replacement.memberIds).toEqual(first.memberIds);
    expect(bots).toHaveLength(template.members.length);
  });

  test('does not adopt unrelated same-name rooms or bots, or add private bots to a new room', async () => {
    const { bots, rooms, restart } = fixture();
    const template = BOT_TEAMS[0];
    bots.push({ id: 'mine', name: template.members[0].name.zh });
    rooms.push({ id: 'personal', name: template.name.zh, members: ['mine'] });
    const team = await restart().install(template.id, 'zh');
    expect(team.memberIds).not.toContain('mine');
    expect(team.roomId).not.toBe('personal');
    expect(team.name).toBe(`${template.name.zh} 2`);
    expect(rooms[0]).toMatchObject({ id: 'personal', members: ['mine'] });
    rooms.pop();
    bots[1].private = true;
    expect((await restart().install(template.id, 'zh')).memberIds).not.toContain(bots[1].id);
  });

  test('browsing an empty catalog and unknown templates never bootstrap the plugin', async () => {
    const manager = new BotTeamManager(() => { throw new Error('Unexpected DS-Bot call'); }, () => ({
      get: () => undefined, set: () => { throw new Error('Unexpected write'); },
    }));
    expect(await manager.list()).toEqual([]);
    expect(await manager.listMembers()).toEqual([]);
    await expect(manager.install('invalid', 'en')).rejects.toThrow('Unknown team template');
    await expect(manager.installMember('invalid', BOT_TEAMS[0].members[0].id)).rejects.toThrow('Unknown team template');
    await expect(manager.installMember(BOT_TEAMS[0].id, 'invalid')).rejects.toThrow('Unknown team member');
  });
});
