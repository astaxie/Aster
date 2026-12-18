import { expect, test, vi } from 'vitest';

import { AsterMail, AsterMailError, AsterMailScope, AsterMailTool } from '../../../shared/asterMail/constants';
import { getAsterMailOAuthConfig } from '../asterMailConfig';
import type { McpOAuthManager } from '../mcpOAuthManager';
import type { McpServerRecord } from '../mcpStore';
import { AsterMailHost } from './host';

function fixture(resource: string = AsterMail.Endpoint) {
  const token = { clientId: AsterMail.ClientId, resource, mailAuthorizationId: 'grant', scope: Object.values(AsterMailScope).join(' ') };
  const server = { enabled: true, id: 'managed' } as McpServerRecord;
  const session = { claudeSessionId: 'dsh:session-root', imPlatform: null as string | null, scheduledTaskId: null as string | null };
  const fetch = vi.fn();
  const resolveAuthorizationHeaders = vi.fn().mockResolvedValue(null);
  const host = new AsterMailHost({ config: getAsterMailOAuthConfig(false), getServer: () => server,
    getManager: () => ({ getToken: () => token, resolveAuthorizationHeaders }) as unknown as McpOAuthManager, getSession: () => session,
    getTurnSignal: () => new AbortController().signal, publish: vi.fn(), fetch });
  return { host, server, token, session, fetch, resolveAuthorizationHeaders };
}

test('only granted protected operations appear after a host tool sync', () => {
  const { host, server, token } = fixture();
  expect(host.listDescriptors().map(tool => tool.name)).toEqual([
    AsterMailTool.SendMessage, AsterMailTool.ReplyMessage, AsterMailTool.ForwardMessage, AsterMailTool.TrashMessage,
  ]);
  token.scope = AsterMailScope.Delete;
  expect(host.listDescriptors().map(tool => tool.name)).toEqual([AsterMailTool.TrashMessage]);
  token.scope = AsterMailScope.Read;
  expect(host.listDescriptors()).toEqual([]);
  server.enabled = false;
  token.scope = AsterMailScope.Send;
  expect(host.listDescriptors()).toEqual([]);
});

test.each(['im', 'scheduled', 'subagent', 'unbound'])('%s cannot start a protected external write', async origin => {
  const { host, session, fetch } = fixture();
  if (origin === 'im') session.imPlatform = 'weixin';
  if (origin === 'scheduled') session.scheduledTaskId = 'task';
  const result = await host.execute(AsterMailTool.SendMessage, {}, {
    coworkSessionId: origin === 'unbound' ? undefined : 'desktop', callId: 'call', agentId: 'main',
    sessionId: origin === 'subagent' ? 'child' : 'session-root',
  });
  expect(result.details.code).toBe(AsterMailError.InsufficientScope);
  expect(fetch).not.toHaveBeenCalled();
});

test('a grant from another endpoint cannot offer or execute protected operations', async () => {
  const { host, resolveAuthorizationHeaders, fetch } = fixture('https://staging.example.com/mail/mcp');
  expect(host.listDescriptors()).toEqual([]);
  const result = await host.execute(AsterMailTool.SendMessage, {}, {
    coworkSessionId: 'desktop', callId: 'call', agentId: 'main', sessionId: 'session-root',
  });
  expect(result.details.code).toBe(AsterMailError.InsufficientScope);
  expect(resolveAuthorizationHeaders).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});

test.each(['dsh:session-root', 'session-root'])('resumed desktop session %s checks the managed credential', async storedId => {
  const { host, session, resolveAuthorizationHeaders, fetch } = fixture();
  session.claudeSessionId = storedId;
  await host.execute(AsterMailTool.SendMessage, {}, {
    coworkSessionId: 'desktop', callId: 'call', agentId: 'main', sessionId: 'session-root',
  });
  expect(resolveAuthorizationHeaders).toHaveBeenCalledWith('managed');
  expect(fetch).not.toHaveBeenCalled();
});
