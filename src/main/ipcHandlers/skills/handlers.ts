import { ipcMain } from '@desktop';

import { type SetSkillEnabledRequest, SkillIpcChannel } from '../../../shared/skills/constants';
import { createAuthRequiredIpcError } from '../../libs/authAccessPolicy';
import { readSkillCatalog } from '../../skills/marketplaceTrust';
import type { SkillManager } from '../../skills/skillManager';

export interface SkillHandlerDeps {
  getSkillManager: () => SkillManager;
  onSkillsPolicyChanged?: () => Promise<void> | void;
  isAuthGateBlocked?: () => boolean;
}

export function registerSkillHandlers(deps: SkillHandlerDeps): void {
  const { getSkillManager, onSkillsPolicyChanged, isAuthGateBlocked } = deps;

  ipcMain.handle('skills:list', () => {
    try {
      const skills = getSkillManager().listSkills();
      return { success: true, skills };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Failed to load skills' };
    }
  });

  ipcMain.handle(SkillIpcChannel.SetEnabled, async (_event, options: SetSkillEnabledRequest) => {
    if (isAuthGateBlocked?.()) return createAuthRequiredIpcError();
    try {
      const skills = getSkillManager().setSkillEnabled(options.id, options.enabled, options.disconnectConnector);
      try {
        await onSkillsPolicyChanged?.();
      } catch (syncError) {
        console.warn('[skills] Failed to sync enabled state to DSH host:', syncError);
      }
      return { success: true, skills };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Failed to update skill' };
    }
  });

  ipcMain.handle('skills:delete', async (_event, id: string) => {
    if (isAuthGateBlocked?.()) return createAuthRequiredIpcError();
    try {
      const skills = await getSkillManager().deleteSkill(id);
      await Promise.resolve(onSkillsPolicyChanged?.()).catch((): void => undefined);
      return { success: true, skills };
    } catch (error) {
      console.error('[skills] Failed to delete skill:', id, error);
      return { success: false, error: error instanceof Error ? error.message : 'Failed to delete skill' };
    }
  });

  ipcMain.handle(SkillIpcChannel.Download, async (_event, source: string) => {
    if (isAuthGateBlocked?.()) return createAuthRequiredIpcError();
    return getSkillManager().downloadSkill(source);
  });

  ipcMain.handle(SkillIpcChannel.Upgrade, async (_event, skillId: string, downloadUrl: string) => {
    if (isAuthGateBlocked?.()) return createAuthRequiredIpcError();
    return getSkillManager().upgradeSkill(skillId, downloadUrl);
  });

  ipcMain.handle('skills:confirmInstall', async (_event, pendingId: string, action: string) => {
    if (isAuthGateBlocked?.()) return createAuthRequiredIpcError();
    const validActions = ['install', 'installDisabled', 'cancel'];
    if (!validActions.includes(action)) {
      return { success: false, error: 'Invalid action' };
    }
    return getSkillManager().confirmPendingInstall(
      pendingId,
      action as 'install' | 'installDisabled' | 'cancel',
    );
  });

  ipcMain.handle('skills:getRoot', () => {
    try {
      const root = getSkillManager().getSkillsRoot();
      return { success: true, path: root };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Failed to resolve skills root' };
    }
  });

  ipcMain.handle('skills:autoRoutingPrompt', () => {
    try {
      const prompt = getSkillManager().buildAutoRoutingPrompt();
      return { success: true, prompt };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Failed to build auto-routing prompt' };
    }
  });

  ipcMain.handle('skills:getConfig', (_event, skillId: string) => {
    return getSkillManager().getSkillConfig(skillId);
  });

  ipcMain.handle('skills:setConfig', async (_event, skillId: string, config: Record<string, string>) => {
    const result = getSkillManager().setSkillConfig(skillId, config);
    if (result.success) {
      await Promise.resolve(onSkillsPolicyChanged?.()).catch((syncError: unknown) => {
        console.warn('[skills] Failed to sync skill policy after config change:', syncError);
      });
    }
    return result;
  });

  ipcMain.handle('skills:getEmailAccountsConfig', (_event, skillId: string) => {
    return getSkillManager().getEmailAccountsConfig(skillId);
  });

  ipcMain.handle('skills:setEmailAccountsConfig', async (_event, skillId: string, config: Parameters<SkillManager['setEmailAccountsConfig']>[1]) => {
    const result = getSkillManager().setEmailAccountsConfig(skillId, config);
    if (result.success) {
      await Promise.resolve(onSkillsPolicyChanged?.()).catch((syncError: unknown) => {
        console.warn('[skills] Failed to sync skill policy after email accounts update:', syncError);
      });
    }
    return result;
  });

  ipcMain.handle('skills:testEmailAccountConnectivity', async (
    _event,
    skillId: string,
    account: Parameters<SkillManager['testEmailAccountConnectivity']>[1],
  ) => {
    return getSkillManager().testEmailAccountConnectivity(skillId, account);
  });

  ipcMain.handle('skills:testEmailConnectivity', async (
    _event,
    skillId: string,
    config: Record<string, string>,
  ) => {
    return getSkillManager().testEmailConnectivity(skillId, config);
  });

  ipcMain.handle(SkillIpcChannel.FetchMarketplace, async () => {
    try {
      const data = JSON.stringify({ data: { value: await readSkillCatalog() } });
      return { success: true, data };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Failed to fetch skill marketplace' };
    }
  });

  // Compatibility no-ops for removed OpenClaw skill sync channels.
  ipcMain.handle('skills:detectFromOpenClaw', () => ({ skills: [] }));
  ipcMain.handle('skills:syncFromOpenClaw', () => ({ synced: [] }));
}
