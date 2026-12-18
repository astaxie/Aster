import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, expect, test, vi } from 'vitest';

import { AppleApp } from '../../../shared/mcp/appleApps';
import { setLanguage } from '../../i18n';
import { readAgenda } from './agenda';
import { readMail, searchMail } from './mail';
import { AppleReadError } from './runJxa';
import { AppleTool, createAppleAppsServer } from './tools';

vi.mock('./mail', () => ({ searchMail: vi.fn(), readMail: vi.fn() }));
vi.mock('./agenda', () => ({ readAgenda: vi.fn() }));

const clients: Client[] = [];
afterEach(async () => {
  await Promise.all(clients.splice(0).map(client => client.close()));
  vi.resetAllMocks();
  setLanguage('zh');
});

async function connect(app: AppleApp) {
  const client = new Client({ name: 'test', version: '1.0.0' });
  clients.push(client);
  const [outgoing, incoming] = InMemoryTransport.createLinkedPair();
  await createAppleAppsServer(app).connect(incoming);
  await client.connect(outgoing);
  return client;
}

test.each([
  [AppleApp.Mail, [AppleTool.SearchMail, AppleTool.ReadMail]],
  [AppleApp.Calendar, [AppleTool.ListEvents]],
  [AppleApp.Reminders, [AppleTool.ListReminders]],
] as const)('exposes only the read tools for %s with serializable input schemas', async (app, names) => {
  const { tools } = await (await connect(app)).listTools();
  expect(tools.map(tool => tool.name)).toEqual(names);
  for (const tool of tools) {
    expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    expect(tool.inputSchema.type).toBe('object');
    expect(tool.inputSchema.properties).toHaveProperty('offset');
  }
});

test('normalizes input dates, limits and pagination over the MCP entry point', async () => {
  const client = await connect(AppleApp.Mail);
  vi.mocked(searchMail).mockResolvedValue({ messages: [], total: 0, nextOffset: null });
  const result = await client.callTool({ name: AppleTool.SearchMail, arguments: {
    query: '  合作会议  ', start: '2026-12-17T09:00:00+08:00', end: '2026-12-18',
  } });
  expect(result.isError).toBeUndefined();
  expect(result.content).toEqual([{ type: 'text', text: JSON.stringify({ messages: [], total: 0, nextOffset: null }) }]);
  expect(searchMail).toHaveBeenCalledWith({ query: '合作会议', start: '2026-12-17T01:00:00.000Z',
    end: new Date('2026-12-18T00:00:00').toISOString(), limit: 10, offset: 0, unreadOnly: false }, expect.any(AbortSignal));
});

test.each([
  [AppleTool.SearchMail, { limit: 31 }],
  [AppleTool.SearchMail, { offset: -1 }],
  [AppleTool.SearchMail, { start: '2026-02-30' }],
  [AppleTool.SearchMail, { start: '2026-12-18', end: '2026-12-17' }],
  [AppleTool.SearchMail, { start: '2026-12-17T10:00:00' }],
  [AppleTool.SearchMail, { query: 'a'.repeat(501) }],
  [AppleTool.ReadMail, { id: 0 }],
  [AppleTool.ReadMail, { id: '42' }],
  [AppleTool.ReadMail, { id: 42, execute: 'malicious' }],
])('rejects invalid %s input without starting Apple Events', async (name, args) => {
  const result = await (await connect(AppleApp.Mail)).callTool({ name, arguments: args });
  expect(result.isError).toBe(true);
  expect(searchMail).not.toHaveBeenCalled();
  expect(readMail).not.toHaveBeenCalled();
});

test('requires a bounded event window and preserves reminder queries for undated tasks', async () => {
  const calendar = await connect(AppleApp.Calendar);
  for (const args of [{}, { start: '2026-01-01', end: '2030-01-01' }]) {
    expect(await calendar.callTool({ name: AppleTool.ListEvents, arguments: args })).toMatchObject({ isError: true });
  }
  expect(readAgenda).not.toHaveBeenCalled();
  vi.mocked(readAgenda).mockResolvedValue({ items: [], total: 0 });
  const reminders = await connect(AppleApp.Reminders);
  expect(await reminders.callTool({ name: AppleTool.ListReminders, arguments: {} })).not.toHaveProperty('isError');
  expect(readAgenda).toHaveBeenCalledWith(AppleApp.Reminders, { includeCompleted: false, offset: 0, limit: 10 }, expect.any(AbortSignal));
});

test.each([
  AppleReadError.Denied, AppleReadError.Missing, AppleReadError.Timeout, 'private message content',
])('returns localized, bounded errors for %s', async error => {
  setLanguage('en');
  vi.mocked(readMail).mockRejectedValue(new Error(error));
  const result = await (await connect(AppleApp.Mail)).callTool({ name: AppleTool.ReadMail, arguments: { id: 42 } });
  expect(result.isError).toBe(true);
  const content = JSON.stringify(result.content);
  expect(content).not.toContain(error);
  expect(content).not.toContain('mcpApple');
});
