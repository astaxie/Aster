import { ipcMain } from '@desktop';

import { BotTeamIpc } from '../../../shared/bots/constants';
import { BotTeamManager } from '../../bots/teams';
import type { DshHostManager } from '../../libs/dsh/dshHostManager';
import type { SqliteStore } from '../../sqliteStore';

interface BotTeamHandlerDeps {
  getHostManager: () => Pick<DshHostManager, 'isReady' | 'start' | 'getClient'>;
  getStore: () => SqliteStore;
  isAuthGateBlocked: () => boolean;
}

export function registerBotTeamHandlers({ getHostManager, getStore, isAuthGateBlocked }: BotTeamHandlerDeps): void {
  function requireAccess() {
    if (isAuthGateBlocked()) throw new Error('Authentication is required.');
  }

  // Delay host startup until a validated installation or a non-empty status lookup.
  const teams = new BotTeamManager(async () => {
    requireAccess();
    const host = getHostManager();
    if (!host.isReady()) await host.start();
    requireAccess();
    return host.getClient();
  }, getStore);

  ipcMain.handle(BotTeamIpc.List, async () => {
    requireAccess();
    return teams.list();
  });

  ipcMain.handle(BotTeamIpc.ListMembers, async () => {
    requireAccess();
    return teams.listMembers();
  });

  ipcMain.handle(BotTeamIpc.Install, async (_event, templateId: string, language: string) => {
    if (typeof templateId !== 'string' || (language !== 'zh' && language !== 'en')) {
      throw new Error('Invalid bot team request');
    }
    requireAccess();
    return teams.install(templateId, language);
  });

  ipcMain.handle(BotTeamIpc.InstallMember, async (_event, templateId: string, memberId: string, language: string) => {
    if (typeof templateId !== 'string' || typeof memberId !== 'string' || (language !== 'zh' && language !== 'en')) {
      throw new Error('Invalid bot member request');
    }
    requireAccess();
    return teams.installMember(templateId, memberId, language);
  });
}
