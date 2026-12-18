import { randomUUID } from 'node:crypto';
import { DEFAULT_TOOL_CALL_TIMEOUT_MS, publicSseToolName } from './mcp-sse-bridge-helpers.mjs';

// Aster owns both the tool catalogue and the authenticated HTTP endpoints.
// Mount the catalogue immediately and open a connection only for an actual call.
export function registerDesktopMcp(ctx, name, config, createTool) {
  const url = new URL(config.url);
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !url.port || url.username || url.password
      || url.pathname !== '/desktop-mcp/' + name || url.search || url.hash || !config.headers['x-aster-desktop-token']) {
    throw new Error('Invalid Aster desktop endpoint');
  }
  const tools = ctx.get('tools');
  const lifetime = new AbortController();
  const disposers = [];
  function dispose() {
    lifetime.abort();
    for (const unregister of disposers.splice(0)) {
      try { unregister(); } catch (error) { ctx.logger.warn('[Aster:DesktopMcp] ' + error.message); }
    }
  }
  async function call(tool, args, execution) {
    const id = randomUUID();
    const signals = [lifetime.signal, AbortSignal.timeout(config.toolCallTimeoutMs ?? DEFAULT_TOOL_CALL_TIMEOUT_MS)];
    if (execution?.signal) signals.push(execution.signal);
    const signal = AbortSignal.any(signals);
    signal.throwIfAborted();
    const response = await fetch(url, {
      method: 'POST', redirect: 'error', signal,
      headers: { ...config.headers, 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: tool, arguments: args } }),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error('Aster desktop tool returned HTTP ' + response.status);
    }
    const reply = await response.json();
    if (reply.jsonrpc !== '2.0' || reply.id !== id) throw new Error('Invalid Aster desktop tool response');
    if (reply.error) throw new Error(reply.error.message);
    return reply.result;
  }
  try {
    for (const tool of config.desktopTools) {
      const definition = createTool(ctx, {
        name: publicSseToolName(name, tool.name), rawName: tool.name,
        description: tool.description, inputSchema: tool.inputSchema,
        call: (args, execution) => call(tool.name, args, execution),
      });
      disposers.push(tools.register(definition));
    }
    return dispose;
  } catch (error) {
    dispose();
    throw error;
  }
}
