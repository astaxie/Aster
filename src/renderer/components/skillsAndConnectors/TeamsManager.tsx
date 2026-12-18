import { ChevronRightIcon, MagnifyingGlassIcon, PlusIcon, XMarkIcon } from '@heroicons/react/24/outline';
import type { BotTeamMember, BotTeamTemplate } from '@shared/bots/teams';
import React, { useEffect, useRef, useState } from 'react';

import { installBotMember, installBotTeam, listInstalledMembers, listInstalledTeams } from '../../services/botTeams';
import { i18nService } from '../../services/i18n';
import { BOT_TEAMS, matchesMarketplaceQuery, memberSearchText, teamSearchText } from '../../services/marketplace';
import AgentAvatarIcon from '../agent/AgentAvatarIcon';
import { MANAGEMENT_BODY_TEXT, MANAGEMENT_META_TEXT } from '../common/managementTypography';
import Modal from '../common/Modal';
import { BotWorkspaceCreate, type BotWorkspaceTarget } from '../dsh/pluginViewModel';

interface TeamsManagerProps {
  initialTeam?: BotTeamTemplate;
  initialMember?: BotTeamMember;
  onShowBots: (target: BotWorkspaceTarget) => void;
  onClose?: () => void;
}

interface InstalledRoles {
  teams: Record<string, string>;
  members: Record<string, Record<string, string>>;
}

const TeamsManager: React.FC<TeamsManagerProps> = ({ initialTeam, initialMember, onShowBots, onClose }) => {
  const language = i18nService.getLanguage();
  const t = (key: string) => i18nService.t(key);
  const [query, setQuery] = useState(initialMember?.name[language] ?? '');
  const [showGroups, setShowGroups] = useState(!!initialTeam);
  const [detail, setDetail] = useState(initialTeam);
  const [installed, setInstalled] = useState<InstalledRoles>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [installing, setInstalling] = useState<string>();
  const [failedItem, setFailedItem] = useState<string>();
  const openAfterInstall = useRef(false);

  useEffect(() => {
    let active = true;
    setLoadFailed(false);
    void Promise.all([listInstalledTeams(), listInstalledMembers()]).then(([teams, members]) => {
      if (active) setInstalled({ teams, members });
    }).catch(error => {
      console.error('[TeamsManager] Could not load colleagues and groups:', error);
      if (active) setLoadFailed(true);
    });
    return () => {
      active = false;
      openAfterInstall.current = false;
    };
  }, [attempt]);

  const addOrOpen = async (team: BotTeamTemplate, member?: BotTeamMember) => {
    if (!installed || installing) return;
    const id = member ? `${team.id}/${member.id}` : team.id;
    const current = member ? installed.members[team.id]?.[member.id] : installed.teams[team.id];
    setFailedItem(undefined);
    setInstalling(id);
    openAfterInstall.current = true;
    try {
      const chatId = current ?? (member ? await installBotMember(team.id, member.id) : await installBotTeam(team.id));
      if (openAfterInstall.current) {
        onShowBots(member ? { botId: chatId } : { groupId: chatId });
      } else {
        // The user dismissed the detail sheet while an install was in flight.
        setAttempt(value => value + 1);
      }
    } catch (error) {
      console.error('[TeamsManager] Could not add colleague or group:', error);
      setFailedItem(id);
      // A group can have created members before room creation failed.
      setAttempt(value => value + 1);
    } finally {
      setInstalling(undefined);
    }
  };

  const action = (team: BotTeamTemplate, member?: BotTeamMember) => {
    const id = member ? `${team.id}/${member.id}` : team.id;
    const added = member ? installed?.members[team.id]?.[member.id] : installed?.teams[team.id];
    const addLabel = member ? 'marketplaceMemberAdd' : 'marketplaceTeamEnable';
    const openLabel = member ? 'marketplaceMemberOpen' : 'marketplaceTeamOpen';
    const label = t(installing === id ? 'marketplaceTeamEnabling' : added ? openLabel : addLabel);
    return (
      <div className="flex shrink-0 flex-col items-end gap-1">
        <button type="button" onClick={() => void addOrOpen(team, member)} disabled={!installed || !!installing}
          aria-label={`${label} · ${(member ?? team).name[language]}`}
          className="rounded-lg bg-action px-3.5 py-2 text-sm font-semibold text-action-foreground transition-colors hover:bg-action-hover focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed disabled:opacity-50">
          {label}
        </button>
        {failedItem === id && <p role="alert" className="max-w-40 text-sm text-red-600 dark:text-red-400">{t('marketplaceTeamEnableError')}</p>}
      </div>
    );
  };

  const roles = (team: BotTeamTemplate, expanded = false) => (
    <ul aria-label={t('marketplaceTeamMembers')} className={expanded ? 'space-y-4' : 'space-y-2.5'}>
      {team.members.map((member, index) => (
        <li key={member.id} className={`flex gap-3 ${expanded ? 'items-start' : 'items-center'}`}>
          <AgentAvatarIcon value={member.icon} expertFallback className={expanded ? 'h-10 w-10' : 'h-8 w-8'} />
          <div className="min-w-0 flex-1">
            <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 ${MANAGEMENT_BODY_TEXT} text-foreground`}>
              <span className={expanded ? 'font-semibold' : 'font-medium'}>{member.name[language]}</span>
              {index === 0 && <span className={`rounded-md bg-primary/10 px-1.5 py-0.5 ${MANAGEMENT_META_TEXT} text-primary`}>{t('marketplaceTeamLead')}</span>}
            </div>
            {expanded && <p className="mt-1 text-sm leading-5 text-secondary">{member.description[language]}</p>}
          </div>
          {expanded && action(team, member)}
        </li>
      ))}
    </ul>
  );

  const teams = BOT_TEAMS.filter(team => matchesMarketplaceQuery(`${t('marketplaceTeamsTitle')} ${teamSearchText(team)}`, query));
  const members = BOT_TEAMS.flatMap(team => team.members
    .filter(member => matchesMarketplaceQuery(`${t('marketplaceTeams')} ${memberSearchText(team, member)}`, query))
    .map(member => ({ team, member })));
  const closeDetail = () => {
    openAfterInstall.current = false;
    setDetail(undefined);
  };
  const status = loadFailed ? (
    <p role="alert" className="text-sm text-secondary">
      {t('marketplaceTeamLoadError')}
      <button type="button" onClick={() => setAttempt(value => value + 1)} className="ml-2 text-primary hover:underline">{t('retry')}</button>
    </p>
  ) : !installed && <p role="status" className="text-sm text-secondary">{t('loading')}</p>;
  const showDetail = (team: BotTeamTemplate) => {
    openAfterInstall.current = false;
    setDetail(team);
  };

  const tab = (groups: boolean, label: string) => (
    <button type="button" aria-pressed={groups === showGroups} onClick={() => setShowGroups(groups)}
      className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${groups === showGroups
        ? 'bg-surface text-foreground shadow-sm' : 'text-secondary hover:text-foreground'}`}>
      {label}
    </button>
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-foreground">{t(onClose ? 'marketplaceAddTitle' : 'marketplaceTeams')}</h1>
        {onClose && (
          <button type="button" autoFocus aria-label={t('close')} onClick={onClose} className="rounded-lg p-1.5 text-secondary hover:bg-surface-raised hover:text-foreground">
            <XMarkIcon className="h-5 w-5" />
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-xl bg-surface-raised p-1">
          {tab(false, t('marketplaceIndividuals'))}
          {tab(true, t('marketplaceTeamsTitle'))}
        </div>
        <label className="relative w-full sm:w-80">
          <MagnifyingGlassIcon aria-hidden="true" className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
          <input type="search" value={query} onChange={event => setQuery(event.target.value)}
            aria-label={t('marketplaceTeamsSearch')} placeholder={t('marketplaceTeamsSearch')}
            className="h-9 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm text-foreground outline-none placeholder:text-muted focus:border-primary" />
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-secondary">{t(showGroups ? 'marketplaceGroupHint' : 'marketplaceMemberHint')}</p>
        {onClose && (
          <button type="button" disabled={!!installing} onClick={() => onShowBots({ create: showGroups ? BotWorkspaceCreate.Group : BotWorkspaceCreate.Member })}
            className="inline-flex items-center gap-1 rounded-md font-medium text-primary hover:underline disabled:opacity-50">
            <PlusIcon aria-hidden="true" className="h-4 w-4" />
            {t(showGroups ? 'marketplaceCustomGroup' : 'marketplaceCustomMember')}
          </button>
        )}
      </div>
      {!detail && status}
      {!(showGroups ? teams : members).length && <p role="status" className="py-12 text-center text-sm text-secondary">{t('marketplaceNoMatches')}</p>}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] gap-4">
        {!showGroups && members.map(({ team, member }) => (
          <article key={`${team.id}/${member.id}`} className="flex min-w-0 flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
            <div className="flex items-center gap-3">
              <AgentAvatarIcon value={member.icon} expertFallback className="h-10 w-10 shrink-0" />
              <h2 className="font-semibold text-foreground">{member.name[language]}</h2>
            </div>
            <p className="flex-1 text-sm leading-5 text-secondary">{member.description[language]}</p>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button type="button" onClick={() => showDetail(team)} className="inline-flex items-center gap-1 rounded text-sm text-secondary hover:text-primary">
                {team.name[language]}<ChevronRightIcon aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
              {action(team, member)}
            </div>
          </article>
        ))}
        {showGroups && teams.map(team => (
          <article key={team.id} className="flex min-w-0 flex-col gap-4 rounded-2xl border border-border bg-surface p-5">
            <div className="flex-1">
              <h2 className="font-semibold text-foreground">{team.name[language]}</h2>
              <p className="mt-2 text-sm leading-5 text-secondary">{team.description[language]}</p>
            </div>
            {roles(team)}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
              <button type="button" aria-label={`${t('marketplaceTeamRoles')} · ${team.name[language]}`}
                onClick={() => showDetail(team)}
                className="inline-flex items-center gap-1 rounded text-sm text-secondary hover:text-primary focus-visible:ring-2 focus-visible:ring-primary/50">
                {t('marketplaceTeamRoles')}<ChevronRightIcon aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
              {action(team)}
            </div>
          </article>
        ))}
      </div>
      {detail && (
        <Modal onClose={closeDetail} onEscape={closeDetail} className="mx-5 flex max-h-[85vh] w-full max-w-[560px] flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xl">
          <div role="dialog" aria-modal="true" aria-labelledby="team-detail-title" className="flex min-h-0 flex-col">
            <div className="flex items-center justify-between gap-3 px-6 pt-5">
              <h2 id="team-detail-title" className="text-xl font-semibold text-foreground">{detail.name[language]}</h2>
              <button type="button" autoFocus aria-label={t('close')} onClick={closeDetail} className="rounded-lg p-1.5 text-secondary hover:bg-surface-raised hover:text-foreground">
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 overflow-y-auto overscroll-contain px-6 pb-6 pt-3">
              <p className="text-sm leading-6 text-secondary">{detail.description[language]}</p>
              <h3 className="mb-4 mt-6 text-sm font-semibold text-foreground">{t('marketplaceTeamMembers')}</h3>
              {roles(detail, true)}
              <h3 className="mb-2 mt-6 text-sm font-semibold text-foreground">{t('marketplaceTeamExample')}</h3>
              <p className="rounded-xl bg-surface-raised px-4 py-3 text-sm leading-6 text-secondary">{detail.starter[language]}</p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border px-6 py-4">
              {status}
              {action(detail)}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default TeamsManager;
