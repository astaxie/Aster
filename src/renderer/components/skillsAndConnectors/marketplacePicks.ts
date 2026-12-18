import { BookOpenIcon, ChartBarIcon, ClipboardDocumentCheckIcon, DocumentTextIcon, MagnifyingGlassIcon, TableCellsIcon } from '@heroicons/react/24/outline';

import { AsterMail } from '../../../shared/asterMail/constants';
import { WECOM_CONNECTOR_ID } from '../../../shared/mcp/cliConnector';
import type { LocalizedText, MarketplaceSkill } from '../../types/skill';

export const MarketplaceFilter = { Picks: 'aster-picks', All: 'all' } as const;

// The catalog controls availability and the order here controls the shortlist.
export const skillPicks = new Map([
  ['data-analysis', { example: 'marketplacePickAnalysis', Icon: TableCellsIcon, color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' }],
  ['consulting-analysis', { example: 'marketplacePickResearch', Icon: MagnifyingGlassIcon, color: 'bg-sky-500/10 text-sky-600 dark:text-sky-400' }],
  ['doc-coauthoring', { example: 'marketplacePickWriting', Icon: DocumentTextIcon, color: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400' }],
  ['chart-visualization', { example: 'marketplacePickCharts', Icon: ChartBarIcon, color: 'bg-amber-500/10 text-amber-700 dark:text-amber-400' }],
  ['project-handoff', { example: 'marketplacePickHandoff', Icon: ClipboardDocumentCheckIcon, color: 'bg-teal-500/10 text-teal-600 dark:text-teal-400' }],
  ['knowledge-wiki', { example: 'marketplacePickKnowledge', Icon: BookOpenIcon, color: 'bg-violet-500/10 text-violet-600 dark:text-violet-400' }],
]);

export const connectorPicks = new Map([
  [AsterMail.RegistryId, 'marketplacePickMail'],
  ['connector-feishu', 'marketplacePickFeishu'],
  [WECOM_CONNECTOR_ID, 'marketplacePickWecom'],
]);

function searchableText(value?: string | LocalizedText): string {
  if (!value) return '';
  return typeof value === 'string' ? value : [value.zh, value.en].join(' ');
}

export function marketplaceSkillSearchText(skill: MarketplaceSkill): string {
  return [
    skill.id, skill.name, searchableText(skill.displayName), searchableText(skill.description), ...(skill.tags ?? []),
  ].join(' ');
}

export function selectMarketplacePicks<T extends { id: string }>(
  catalog: readonly T[], picks: ReadonlyMap<string, unknown>,
): T[] {
  const byId = new Map(catalog.map(item => [item.id, item]));
  const selected: T[] = [];
  for (const id of picks.keys()) {
    const item = byId.get(id);
    if (item) selected.push(item);
  }
  return selected;
}
