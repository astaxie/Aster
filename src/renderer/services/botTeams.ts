import { i18nService } from './i18n';

export async function listInstalledTeams(): Promise<Record<string, string>> {
  const teams = await window.aster.botTeams.list();
  return Object.fromEntries(teams.map(team => [team.templateId, team.roomId]));
}

export async function installBotTeam(templateId: string): Promise<string> {
  const team = await window.aster.botTeams.install(templateId, i18nService.getLanguage());
  return team.roomId;
}

export async function listInstalledMembers(): Promise<Record<string, Record<string, string>>> {
  const members = await window.aster.botTeams.listMembers();
  const installed: Record<string, Record<string, string>> = {};
  for (const { templateId, memberId, botId } of members) {
    installed[templateId] ??= {};
    installed[templateId][memberId] = botId;
  }
  return installed;
}

export async function installBotMember(templateId: string, memberId: string): Promise<string> {
  const member = await window.aster.botTeams.installMember(templateId, memberId, i18nService.getLanguage());
  return member.botId;
}
