import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { CoworkSessionSource } from '../../shared/cowork/constants';
import { DSH_PROFILE_DIR_NAME, DSH_SESSION_ID_PREFIX } from '../../shared/dshEngine/hostConstants';
import { record } from '../libs/dsh/dshSubagentHistory';

// DS Bot's stable bot and room IDs identify their first DSH sessions. Moving a
// conversation to another folder or starting a new part rotates its sessionId.
function collectSessionIds(state: Record<string, unknown>): Set<string> {
  const ids = new Set<string>();
  const add = (id: unknown) => {
    if (typeof id === 'string' && id.trim()) ids.add(id.trim());
  };
  const addParts = (parts: unknown) => {
    if (Array.isArray(parts)) parts.forEach(part => add(record(part).sessionId));
  };
  for (const [id, value] of Object.entries(record(state.bots))) {
    const bot = record(value);
    add(id);
    add(bot.sessionId);
    addParts(bot.segments);
    if (Array.isArray(bot.tasks)) {
      for (const task of bot.tasks) {
        add(record(task).sessionId);
        addParts(record(task).segments);
      }
    }
  }
  for (const [id, value] of Object.entries(record(state.rooms))) {
    const room = record(value);
    add(id);
    add(room.sessionId);
    addParts(room.parts);
    Object.values(record(room.sessions)).forEach(add);
    Object.values(record(room.segments)).forEach(addParts);
  }
  if (Array.isArray(state.privateArchives)) {
    for (const archive of state.privateArchives) {
      const { sessionIds } = record(archive);
      if (Array.isArray(sessionIds)) sessionIds.forEach(add);
    }
  }
  return ids;
}

/** Read the local roster without calling DS Bot's state RPC, which creates a bot on first use. */
export class BotSessionIndex {
  private readonly statePath: string;
  private stamp = '';
  private ids = new Set<string>();
  private storedIds = '[]';

  constructor(userDataDir: string) {
    this.statePath = join(userDataDir, DSH_PROFILE_DIR_NAME, 'bot', 'state.json');
  }

  private refresh(): void {
    try {
      const stat = statSync(this.statePath, { throwIfNoEntry: false });
      if (!stat) return;
      const stamp = `${stat.ino}:${stat.mtimeMs}:${stat.size}`;
      if (stamp === this.stamp) return;
      const state = record(JSON.parse(readFileSync(this.statePath, 'utf8')));
      if (!state.bots && !state.rooms) return;
      this.ids = collectSessionIds(state);
      this.storedIds = JSON.stringify(Array.from(this.ids, id => DSH_SESSION_ID_PREFIX + id));
      this.stamp = stamp;
    } catch {
      // Keep the last good snapshot if the roster is temporarily unavailable.
    }
  }

  has(dshSessionId: string): boolean {
    this.refresh();
    return this.ids.has(dshSessionId);
  }

  // Older builds mirrored Bot journals into Cowork. Keep the journals and
  // exclude those mirrors before applying search, counts, and pagination.
  visibilityFilter() {
    this.refresh();
    if (!this.ids.size) return null;
    return {
      sql: `(s.source IS NOT ? OR s.claude_session_id IS NULL
        OR s.claude_session_id NOT IN (SELECT value FROM json_each(?)))`,
      parameters: [CoworkSessionSource.DshExternal, this.storedIds],
    };
  }
}
