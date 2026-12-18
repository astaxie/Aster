// Aster's host entry for the pinned Fei-Craft DS Bot package.
// Link the host before profile reconciliation. Otherwise DSH HMR can evict
// partially linked CommonJS dependencies during the upstream apply() import.
import './node_modules/ds-bot/index.js';
import { apply as applyDsBot } from 'ds-bot';
import { getHostState, resolveSessionContext } from '../shared-state.mjs';

export { name, inject } from 'ds-bot';

export function apply(ctx, config = {}) {
  const state = getHostState(ctx);
  // DS Bot shares the web server with other DSH views. Allow its routes (including
  // Canvas), but keep its standalone PWA title, manifest and icons off the shared index.
  const bot = ctx.extend({
    // Aster's model bridge needs the original session ID for turn attribution.
    // Bot stream hooks rewrite it to a cache key and can issue extra vision calls.
    on(event, listener, ...args) {
      if (event !== 'llm/stream') return ctx.on(event, listener, ...args);
      return ctx.on(event, function (request, next) {
        const bound = resolveSessionContext(ctx, state, request.sessionId);
        if (bound?.coworkSessionId) return next();
        return listener.call(this, request, next);
      }, ...args);
    },
    get webServer() {
      const server = this.get('webServer');
      if (!server) return undefined;
      return { register: route => server.register(route), tapIndex: () => () => {} };
    },
  });
  return applyDsBot(bot, {
    ...config,
    telemetry: false,
    updateCheck: false,
    codeMode: { ...config.codeMode, enabled: false },
  });
}
