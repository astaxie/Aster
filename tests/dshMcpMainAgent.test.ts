import { expect, test, vi } from 'vitest';

import { apply as applyOps } from '../dsh-bundles/aster-host/plugins/ops-rpc.mjs';
import { getHostState } from '../dsh-bundles/aster-host/plugins/shared-state.mjs';
import { apply as applyDisclosure } from '../dsh-bundles/aster-host/plugins/tool-disclosure.mjs';
import { AgentId } from '../src/shared/agent/constants';
import { DshOpsAction } from '../src/shared/dshEngine/hostConstants';

vi.mock('@deepseek-ai/dsh-tools', () => ({ defineTool: (tool: unknown) => tool }));
vi.mock('@deepseek-ai/dsh-session', () => ({}));
vi.mock('@deepseek-ai/dsh-home-paths', () => ({ dshHomePath: (name: string) => name }));
vi.mock('../dsh-bundles/aster-host/plugins/mcp-sse-bridge.mjs', () => ({
  createMcpSseBridge: () => ({
    disposeRemovedOrChanged: vi.fn(),
    sync: () => ({ registered: [], errors: [] }),
    list: () => [],
  }),
}));

const read = 'mcp__mail-123__read';
const blocked = 'mcp__mail-123__blocked';
const other = 'mcp__mail-123__other__read';
const mail = { name: 'mail-123', command: 'node', mainAgentOnly: true, toolFilter: { exclude: ['blocked'] } };
const unrelated = { name: 'mail-123__other', command: 'node' };
const mainBinding = { agentId: AgentId.Main, coworkSessionId: 'session' };

function setup() {
  const restricted = new Map<string, string[]>();
  const createAgent = (id: string, header = {}) => ({
    id,
    session: { header, requestHeader: () => ({ tools: [{ name: read }] }) },
    ctx: { tools: { restrict({ deny }: { deny: string[] }) {
      restricted.set(id, deny);
      return () => restricted.delete(id);
    } } },
  });
  const main = createAgent('desktop');
  const specialist = createAgent('specialist');
  const fallback = createAgent('fallback');
  const child = createAgent('child', { origin: 'subagent', parentSession: main.id });
  const delegated = createAgent('delegated', { origin: 'subagent', parentSession: specialist.id });
  const agents = [main, specialist, fallback, child, delegated];
  const dispose = vi.fn();
  const list = vi.fn<() => { name: string }[]>(() => []);
  const register = vi.fn(() => dispose);
  const services: Record<string, unknown> = {
    agents: { list: () => agents, get: (id: string) => agents.find(agent => agent.id === id) },
    mcpManager: { register, list },
  };
  const ctx = {
    get: (name: string) => services[name],
    on: vi.fn(), effect: vi.fn(),
    connection: { fetch: { register: vi.fn() } },
    tools: {
      view: () => ({ restrictableNames: new Set([read, blocked, other]) }),
      register: vi.fn(), guard: vi.fn(),
    },
  };
  applyOps(ctx);
  applyDisclosure(ctx);
  const state = getHostState(ctx);
  const guard = ctx.tools.guard.mock.calls[0][0];
  const rpc = ctx.connection.fetch.register.mock.calls[0][0].fetch;
  const call = async (action: DshOpsAction, payload: object) => {
    const response = await rpc({ json: () => ({ action, payload }) });
    expect(response.ok).toBe(true);
  };
  const bind = (payload: object) => call(DshOpsAction.BindSessionContext, payload);
  return { state, main, specialist, fallback, child, delegated, restricted, guard, call, bind, register, dispose, list };
}

test('main-only MCP tools require a direct main binding for both discovery and execution', async () => {
  const { state, main, specialist, fallback, child, delegated, restricted, guard, bind } = setup();
  await bind({ sessionId: specialist.id, agentId: 'expert', coworkSessionId: 'other-session' });
  await bind({ sessionId: fallback.id, agentId: AgentId.Main });
  await bind({ sessionId: child.id, ...mainBinding });
  state.delegatedChildAgents.set(delegated.id, { targetAgentId: AgentId.Main, rootCoworkSessionId: 'session' });

  await state.syncMcpServers({ servers: [mail, unrelated] });
  expect(guard({ name: read })).toBeDefined();
  expect(guard({ agent: main, name: read })).toBeDefined();
  await bind({ sessionId: main.id, ...mainBinding });
  expect(restricted.get(main.id)).toEqual([blocked]);
  expect(guard({ agent: main, name: read })).toBeUndefined();
  expect(guard({ agent: main, name: blocked })).toBeDefined();
  for (const agent of [specialist, fallback, child, delegated]) {
    expect(restricted.get(agent.id)).toEqual([blocked, read]);
    expect(guard({ agent, name: read })).toBeDefined();
    expect(guard({ agent, name: other })).toBeUndefined();
  }
  await bind({ sessionId: main.id, unbind: true });
  expect(restricted.get(main.id)).toContain(read);
  expect(guard({ agent: main, name: read })).toBeDefined();

  await state.syncMcpServers({ servers: [{ ...mail, mainAgentOnly: false }, unrelated] });
  expect(restricted.get(specialist.id)).toEqual([blocked]);
  expect(guard({ agent: specialist, name: read })).toBeUndefined();
});

test('remote main access follows the bound turn and the explicit agent allowlist', async () => {
  const { state, main, restricted, guard, bind } = setup();
  await state.syncMcpServers({ servers: [mail] });
  const binding = { sessionId: main.id, ...mainBinding };
  for (const remote of [
    { remoteRequestId: '' },
    { remoteRequestId: 'first' },
    { remoteRequestId: 'second', remoteAllowedAgentIds: ['expert'] },
    { remoteRequestId: '  ', remoteAllowedAgentIds: [AgentId.Main] },
    { remoteRequestId: null, remoteAllowedAgentIds: [AgentId.Main] },
  ]) {
    await bind({ ...binding, ...remote });
    expect(restricted.get(main.id)).toContain(read);
    expect(guard({ agent: main, name: read })).toBeDefined();
  }
  await bind({ ...binding, remoteRequestId: 'third', remoteAllowedAgentIds: [AgentId.Main] });
  expect(restricted.get(main.id)).toEqual([blocked]);
  expect(guard({ agent: main, name: read })).toBeUndefined();
});

test('restoring a delegated binding hides tools from an already running session', async () => {
  const { state, main, restricted, guard, bind, call } = setup();
  await bind({ sessionId: main.id, ...mainBinding });
  await state.syncMcpServers({ servers: [mail] });
  expect(restricted.get(main.id)).toEqual([blocked]);
  await call(DshOpsAction.SyncSubagentBindings, {
    bindings: [{ childSessionId: main.id, targetAgentId: AgentId.Main }],
  });
  expect(restricted.get(main.id)).toContain(read);
  expect(guard({ agent: main, name: read })).toBeDefined();
});

test('disabling immediately revokes access through slow unmount and re-enabling restores the scope', async () => {
  const { state, main, specialist, restricted, guard, bind, dispose, register, list } = setup();
  await bind({ sessionId: main.id, ...mainBinding });
  await state.syncMcpServers({ servers: [mail] });
  await state.syncMcpServers({ servers: [mail] });
  expect(register).toHaveBeenCalledTimes(1);

  const duringDisposal = vi.fn();
  dispose.mockImplementationOnce(() => duringDisposal(guard({ agent: main, name: read })));
  list.mockReturnValue([{ name: mail.name }]);
  await state.syncMcpServers({ servers: [{ ...mail, enabled: false }] });
  expect(duringDisposal).toHaveBeenCalledWith(expect.objectContaining({ reason: expect.any(String) }));
  expect(restricted.get(main.id)).toContain(read);
  expect(guard({ agent: main, name: read })).toBeDefined();
  expect(guard({ agent: specialist, name: read })).toBeDefined();

  list.mockReturnValue([]);
  await state.syncMcpServers({ servers: [] });
  expect(state.mainAgentOnlyMcpServers.size).toBe(0);
  expect(state.mcpToolFilters.size).toBe(0);
  await state.syncMcpServers({ servers: [mail] });
  expect(guard({ agent: main, name: read })).toBeUndefined();
  expect(guard({ agent: specialist, name: read })).toBeDefined();
});

test('an invalid replacement keeps retained main-only tools revoked until cleanup finishes', async () => {
  const { state, main, specialist, guard, bind, list } = setup();
  await bind({ sessionId: main.id, ...mainBinding });
  await state.syncMcpServers({ servers: [mail] });
  list.mockReturnValue([{ name: mail.name }]);

  const result = await state.syncMcpServers({ servers: [{ ...mail, command: '' }] });
  expect(result.errors).toEqual([`${mail.name}: stdio server requires "command"`]);
  expect(guard({ agent: main, name: read })).toBeDefined();
  expect(guard({ agent: specialist, name: read })).toBeDefined();
  expect(state.mainAgentOnlyMcpServers.has(mail.name)).toBe(true);

  list.mockReturnValue([]);
  await state.syncMcpServers({ servers: [] });
  expect(state.mainAgentOnlyMcpServers.size).toBe(0);
  expect(state.mcpToolFilters.size).toBe(0);
});

test('a failed first registration leaves an existing unrelated manager entry accessible', async () => {
  const { state, specialist, guard, register, list } = setup();
  list.mockReturnValue([{ name: mail.name }]);
  register.mockImplementationOnce(() => { throw new Error('already configured'); });
  const result = await state.syncMcpServers({ servers: [mail] });
  expect(result.errors).toEqual([`${mail.name}: already configured`]);
  expect(state.mainAgentOnlyMcpServers.size).toBe(0);
  expect(guard({ agent: specialist, name: read })).toBeUndefined();
});
