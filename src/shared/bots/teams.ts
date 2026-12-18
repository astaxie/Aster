export interface BotTeamText {
  zh: string;
  en: string;
}

export interface BotTeamMember {
  id: string;
  name: BotTeamText;
  description: BotTeamText;
  icon: string;
  instructions: BotTeamText;
}

export interface BotTeamTemplate {
  id: string;
  name: BotTeamText;
  description: BotTeamText;
  starter: BotTeamText;
  members: BotTeamMember[];
}

export interface InstalledBotTeam {
  templateId: string;
  roomId: string;
  name: string;
  memberIds: string[];
}

export interface InstalledBotMember {
  templateId: string;
  memberId: string;
  botId: string;
}
