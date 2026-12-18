import catalog from '../../../resources/marketplace/connectors.json';
import { AsterMail, AsterMailReadTools } from '../../shared/asterMail/constants';
import { DshMcpTransport } from '../../shared/dshEngine/hostConstants';
import { APPLE_MCP_COMMAND, AppleApp } from '../../shared/mcp/appleApps';
import { McpAuthMode } from '../../shared/mcp/auth';
import { McpManagedProvider } from '../../shared/mcp/constants';
import { convertMarketplaceToRegistry } from '../services/mcpMarketplaceInstall';
import { getRegistryEntryDisplayName, getRegistryEntryLocalizedDescription, type McpLanguage, supportsAppleApps } from '../services/mcpRegistryPresentation';
import { type McpFeaturedConnector, type McpMarketplaceServer, type McpRegistryEntry, McpRegistryEntryKind } from '../types/mcp';

export const asterMailEntry: McpRegistryEntry = {
  id: AsterMail.RegistryId,
  icon: 'email.svg',
  name: 'Aster Mail',
  name_zh: 'Aster 邮件',
  descriptionKey: 'asterMailDescription',
  category: 'productivity',
  categoryKey: 'mcpCategoryProductivity',
  transportType: 'http',
  command: '',
  defaultArgs: [],
  oauthProvider: McpManagedProvider.AsterMail,
  connector: {
    url: AsterMail.Endpoint,
    auth: McpAuthMode.OAuth,
    allowedTools: [...AsterMailReadTools],
    examples_zh: ['总结今天收到的未读邮件', '找出本周需要我回复的邮件', '帮我起草对最近一封会议邀请的回复'],
    examples_en: ['Summarize the unread emails I received today', 'Find emails from this week that need a reply', 'Draft a reply to my latest meeting invitation'],
  },
};

export const qichachaEntry: McpRegistryEntry = {
  id: McpManagedProvider.Qichacha,
  icon: 'connector-icons/qichacha.png',
  name: '企查查',
  descriptionKey: 'mcpDesc_qichacha',
  category: 'data-api',
  categoryKey: 'mcpCategoryDataApi',
  transportType: 'http',
  command: 'https://agent.qcc.com/mcp',
  defaultArgs: ['6 servers'],
  oauthProvider: McpManagedProvider.Qichacha,
  kind: McpRegistryEntryKind.Bundle,
  connector: {
    examples_zh: ['查一下小米的工商登记信息', '梳理比亚迪的股东和对外投资', '看看宁德时代最近有哪些经营风险'],
    examples_en: ['Look up the business registration for Xiaomi', 'List BYD’s shareholders and investments', 'Check recent business risks for CATL'],
  },
};

const appleAppInfo = {
  [AppleApp.Mail]: {
    name: 'Apple Mail',
    name_zh: 'Apple 邮件',
    descriptionKey: 'mcpAppleMailDescription',
    connector: {
      examples_zh: ['找出未读邮件里需要我回复的几封，在聊天里逐封拟好回复。', '概括收件箱里最近的邮件，按紧急程度排序。', '搜索和会议邀请有关的邮件，列出需要我确认的事项。'],
      examples_en: ['Find unread emails that need my attention and draft replies in this chat.', 'Summarize recent inbox messages in order of urgency.', 'Find meeting invitations and list what I need to confirm.'],
    },
  },
  [AppleApp.Calendar]: {
    name: 'Apple Calendar',
    name_zh: 'Apple 日历',
    descriptionKey: 'mcpAppleCalendarDescription',
    connector: {
      examples_zh: ['按时间列出今天的日程，标出时间冲突。', '明天下午有哪些空档可以开半小时的会？', '整理本周剩余的会议和地点。'],
      examples_en: ['List today’s events in order and flag any conflicts.', 'When could I fit in a 30-minute meeting tomorrow afternoon?', 'Summarize my remaining meetings this week and their locations.'],
    },
  },
  [AppleApp.Reminders]: {
    name: 'Apple Reminders',
    name_zh: 'Apple 提醒事项',
    descriptionKey: 'mcpAppleRemindersDescription',
    connector: {
      examples_zh: ['列出已逾期和今天到期的提醒事项。', '按清单整理未完成的提醒事项。', '这周还有哪些待办需要跟进？'],
      examples_en: ['List overdue reminders and those due today.', 'Group my incomplete reminders by list.', 'Which tasks need follow-up this week?'],
    },
  },
};

const appleAppEntries: McpRegistryEntry[] = Object.values(AppleApp).map(id => ({
  ...appleAppInfo[id],
  id,
  icon: id,
  category: 'productivity',
  categoryKey: 'mcpCategoryProductivity',
  transportType: DshMcpTransport.Stdio,
  command: APPLE_MCP_COMMAND,
  defaultArgs: [id],
}));

const bundledRegistry = convertMarketplaceToRegistry(catalog.servers);
export const supportedMarketplaceEntries = [asterMailEntry, ...bundledRegistry, qichachaEntry];
const bundledById = new Map(supportedMarketplaceEntries.map(entry => [entry.id, entry]));

const imConnectorSkillIds = new Set(['connector-dingtalk', 'connector-feishu', 'connector-wecom']);

/** Older example messages stored the connector skill ID without recording its source. */
export function matchesBundledConnectorExample(skillId: string, text: string): boolean {
  const entry = bundledById.get(skillId);
  if (entry?.transportType !== 'skill') return false;
  const prompt = text.trim();
  return entry.connector?.examples_zh?.includes(prompt) === true
    || entry.connector?.examples_en?.includes(prompt) === true;
}

export function getImConnectorChatChip(skillId: string, language: McpLanguage) {
  if (!imConnectorSkillIds.has(skillId)) return undefined;
  const entry = bundledById.get(skillId);
  if (!entry) return undefined;
  return {
    name: getRegistryEntryDisplayName(entry, language),
    iconUrl: entry.icon,
    description: getRegistryEntryLocalizedDescription(entry, language),
  };
}

function resolveFeaturedConnector(
  server: McpFeaturedConnector,
  servers: McpMarketplaceServer[],
): McpRegistryEntry | undefined {
  const bundled = bundledById.get(server.id);
  if (!bundled) return;
  if (bundled.oauthProvider) return bundled;
  const definition = 'transportType' in server ? server : servers.find(item => item.id === server.id);
  if (!definition) return bundled;
  // Older development catalogs listed GitHub as a CLI skill.
  if (server.id === 'connector-github' && definition.transportType === 'skill') return bundled;
  const [entry] = convertMarketplaceToRegistry([definition]);
  if (entry && entry.transportType === bundled.transportType && entry.connector?.auth === bundled.connector?.auth) {
    return { ...entry, icon: bundled.icon };
  }
}

function featuredSortOrder(server: McpFeaturedConnector): number {
  return typeof server.sortOrder === 'number' && Number.isFinite(server.sortOrder)
    ? server.sortOrder : Infinity;
}

function selectFeaturedRegistry(
  featured?: McpFeaturedConnector[],
  testMode = false,
  servers: McpMarketplaceServer[] = [],
): McpRegistryEntry[] {
  let entries = bundledRegistry;
  if (Array.isArray(featured)) {
    const selected = new Map<string, McpRegistryEntry>();
    const providers = featured.filter(server => server && typeof server.id === 'string');
    const sorted = [...providers].sort((a, b) => featuredSortOrder(a) - featuredSortOrder(b));
    for (const server of sorted) {
      if (server.enabled === false || selected.has(server.id)) continue;
      const entry = resolveFeaturedConnector(server, servers);
      if (entry) selected.set(entry.id, entry);
    }
    entries = [...selected.values()];
    // Catalogs published before listing controls implicitly pinned both managed providers.
    const legacy = featured.length > 0 && providers.every(server =>
      server.enabled === undefined && server.sortOrder === undefined && !bundledById.get(server.id)?.oauthProvider);
    if (!legacy) return entries;
  }
  const fallback = [asterMailEntry, ...entries];
  if (testMode) fallback.splice(3, 0, qichachaEntry);
  return fallback;
}

// Local app commands always come from this build, including after a catalog refresh.
export function selectMarketplaceRegistry(
  featured?: McpFeaturedConnector[],
  testMode = false,
  servers: McpMarketplaceServer[] = [],
): McpRegistryEntry[] {
  const entries = selectFeaturedRegistry(featured, testMode, servers);
  return supportsAppleApps() ? [...entries, ...appleAppEntries] : entries;
}

// Use the same local listing for first paint and when the desktop bridge is unavailable.
export const bundledMarketplace = {
  registry: selectMarketplaceRegistry(catalog.featuredConnectors),
  categories: catalog.categories,
};
