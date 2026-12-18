import { ArrowRightIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { ExpertUiEvent } from '@shared/agent/presets';
import type { BotTeamMember, BotTeamTemplate } from '@shared/bots/teams';
import React, { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';

import { i18nService } from '../../services/i18n';
import { loadMarketplaceCatalogs, type MarketplaceCatalogs, matchesMarketplaceQuery, memberSearchText, teamSearchText } from '../../services/marketplace';
import { getConnectorSearchText, getRegistryEntryDisplayName, getRegistryEntryLocalizedDescription } from '../../services/mcpRegistryPresentation';
import { resolveLocalizedText, skillService } from '../../services/skill';
import type { RootState } from '../../store';
import type { MarketplaceKit } from '../../types/kit';
import type { MarketplaceSkill } from '../../types/skill';
import AgentAvatarIcon from '../agent/AgentAvatarIcon';
import KitIcon from '../kits/KitIcon';
import { McpIconTile } from '../mcp/McpCard';
import SkillIconTile from '../skills/SkillIconTile';
import { connectorPicks, marketplaceSkillSearchText, selectMarketplacePicks, skillPicks } from './marketplacePicks';
import { SKILLS_CONNECTORS_SECTION_LABEL_KEYS, SkillsConnectorsSection as Section } from './sections';

export interface MarketplaceSelection {
  section: Section;
  team?: BotTeamTemplate;
  member?: BotTeamMember;
  skill?: MarketplaceSkill;
  kit?: MarketplaceKit;
  connectorId?: string;
}

interface DiscoverProps {
  query: string;
  onQueryChange: (query: string) => void;
  onSelect: (item: MarketplaceSelection) => void;
}

interface Card {
  id: string;
  title: string;
  description: string;
  keywords: string;
  icon: React.ReactNode;
  status?: string;
  open: () => void;
}

function searchableText(value?: string | { zh: string; en: string }): string {
  return typeof value === 'string' ? value : `${value?.zh ?? ''} ${value?.en ?? ''}`;
}

const MarketplaceDiscover: React.FC<DiscoverProps> = ({ query, onQueryChange, onSelect }) => {
  const installedSkills = useSelector((state: RootState) => state.skill.skills);
  const [data, setData] = useState<MarketplaceCatalogs>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void loadMarketplaceCatalogs().then(catalogs => { if (active) setData(catalogs); });
    return () => { active = false; };
  }, [attempt]);

  const language = i18nService.getLanguage();
  const t = (key: string) => i18nService.t(key);
  if (!data) return <p role="status" className="py-20 text-center text-sm text-secondary">{t('loading')}</p>;

  const search = query.trim();
  const skills = search ? data.skills : selectMarketplacePicks(data.skills, skillPicks);
  const connectors = search ? data.connectors : selectMarketplacePicks(data.connectors, connectorPicks);
  const groups: Array<{ section: Section; title?: string; items: Card[] }> = [
    {
      section: Section.Skills,
      title: t('marketplaceSkillPicks'),
      items: skills.map(skill => {
        const pick = skillPicks.get(skill.id);
        const installed = installedSkills.find(item => item.id === skill.id);
        return {
          id: skill.id,
          title: skillService.getLocalizedSkillName(skill.id, skill.name),
          description: pick ? t(pick.example) : resolveLocalizedText(skill.description),
          status: installed && t(installed.enabled ? 'skillInstalled' : 'disabled'),
          keywords: marketplaceSkillSearchText(skill),
          icon: <SkillIconTile skillId={skill.id} icon={skill.icon} />,
          open: () => onSelect({ section: Section.Skills, skill }),
        };
      }),
    },
    {
      section: Section.Connectors,
      title: t('marketplaceConnectorPicks'),
      items: connectors.map(entry => {
        const example = connectorPicks.get(entry.id);
        return {
          id: entry.id,
          title: getRegistryEntryDisplayName(entry, language),
          description: example ? t(example) : getRegistryEntryLocalizedDescription(entry, language) || t(entry.descriptionKey),
          keywords: [getConnectorSearchText(entry, i18nService), example && t(example)].join(' '),
          icon: <McpIconTile icon={entry.icon} className="h-10 w-10 rounded-xl" />,
          open: () => onSelect({ section: Section.Connectors, connectorId: entry.id }),
        };
      }),
    },
  ];
  // Other sections remain in the tab bar and participate in full-catalog search.
  if (search) groups.push(
    {
      section: Section.Experts,
      items: [...data.experts].reverse().sort((a, b) => Number(!!b.isNew) - Number(!!a.isNew)).map(expert => ({
        id: expert.id,
        title: language === 'zh' ? expert.name : expert.nameEn,
        description: language === 'zh' ? expert.description : expert.descriptionEn,
        keywords: [expert.name, expert.nameEn, ...expert.tags.map(searchableText), ...expert.skillIds].join(' '),
        icon: <AgentAvatarIcon value={expert.icon} expertFallback />,
        open: () => window.dispatchEvent(new CustomEvent(ExpertUiEvent.OpenPlaza, { detail: { presetId: expert.id } })),
      })),
    },
    {
      section: Section.Teams,
      items: [
        ...data.teams.flatMap(team => team.members.map(member => ({
          id: `${team.id}/${member.id}`,
          title: member.name[language],
          description: member.description[language],
          keywords: `${t('marketplaceTeams')} ${memberSearchText(team, member)}`,
          icon: <AgentAvatarIcon value={member.icon} expertFallback className="h-10 w-10 shrink-0" />,
          open: () => onSelect({ section: Section.Teams, member }),
        }))),
        ...data.teams.map(team => ({
          id: team.id,
          title: team.name[language],
          description: team.description[language],
          keywords: `${t('marketplaceTeamsTitle')} ${teamSearchText(team)}`,
          icon: (
            <span aria-hidden="true" className="flex shrink-0 -space-x-2 pt-1">
              {team.members.slice(0, 3).map(member => (
                <AgentAvatarIcon key={member.id} value={member.icon} expertFallback className="h-7 w-7 ring-2 ring-surface group-hover:ring-surface-raised" />
              ))}
            </span>
          ),
          open: () => onSelect({ section: Section.Teams, team }),
        })),
      ],
    },
    {
      section: Section.Kits,
      items: data.kits.map(kit => ({
        id: kit.id,
        title: resolveLocalizedText(kit.name),
        description: resolveLocalizedText(kit.description),
        keywords: [searchableText(kit.name), ...(kit.skills?.list.map(item => item.id) ?? [])].join(' '),
        icon: <KitIcon icon={kit.icon} className="h-10 w-10 shrink-0" />,
        open: () => onSelect({ section: Section.Kits, kit }),
      })),
    },
  );
  const results = groups.map(({ section, title, items }) => ({
    section,
    title: search ? t(SKILLS_CONNECTORS_SECTION_LABEL_KEYS[section]) : title,
    items: search ? items.filter(item => matchesMarketplaceQuery(
      section === Section.Connectors ? item.keywords : [item.id, item.title, item.keywords, item.description].join(' '),
      search,
    )) : items,
  })).filter(group => group.items.length);

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-foreground">{t('skillsAndConnectors')}</h1>
        <label className="relative w-full sm:w-80">
          <MagnifyingGlassIcon aria-hidden="true" className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
          <input type="search" value={query} onChange={event => onQueryChange(event.target.value)}
            aria-label={t('marketplaceSearch')} placeholder={t('marketplaceSearch')}
            className="h-9 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm text-foreground outline-none placeholder:text-muted focus:border-primary" />
        </label>
      </div>
      {data.incomplete && <div role="alert" className="text-sm text-secondary">
        {t('marketplaceLoadError')}
        <button type="button" onClick={() => setAttempt(value => value + 1)} className="ml-2 text-primary hover:underline">{t('retry')}</button>
      </div>}
      {!results.length && <p role="status" className="py-12 text-center text-sm text-secondary">{t('marketplaceNoMatches')}</p>}
      {results.map(({ section, title, items }) => (
        <section key={section}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="font-semibold text-foreground">{title}
              {search && <span className="ml-2 text-sm font-normal tabular-nums text-muted">{items.length}</span>}
            </h2>
            <button type="button" onClick={() => onSelect({ section })} className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
              {t('marketplaceViewAll')}<ArrowRightIcon aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-3">
            {items.map(item => (
              <button key={item.id} type="button" onClick={item.open}
                className="group flex min-w-0 items-start gap-3 rounded-xl border border-border bg-surface p-4 text-left transition-colors hover:border-primary/40 hover:bg-surface-raised focus-visible:ring-2 focus-visible:ring-primary/50">
                {item.icon}
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-foreground group-hover:text-primary">{item.title}</span>
                    {item.status && <span className="shrink-0 text-xs text-muted">{item.status}</span>}
                  </span>
                  <span className="mt-1 line-clamp-2 text-sm leading-5 text-secondary">{item.description}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
};

export default MarketplaceDiscover;
