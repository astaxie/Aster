import {
  ArrowPathIcon,
  ArrowTopRightOnSquareIcon,
  Cog6ToothIcon,
  ExclamationTriangleIcon,
  PlusIcon,
  PuzzlePieceIcon,
} from '@heroicons/react/24/outline';
import React, { useState } from 'react';

import {
  type DshEmbeddedPluginTarget,
  dshHostService,
} from '@/services/dshHost';
import { i18nService } from '@/services/i18n';

import { MANAGEMENT_PAGE_TITLE_TEXT } from '../common/managementTypography';
import Modal from '../common/Modal';
import ComposeIcon from '../icons/ComposeIcon';
import SidebarBotIcon from '../icons/SidebarBotIcon';
import SidebarToggleIcon from '../icons/SidebarToggleIcon';
import TeamsManager from '../skillsAndConnectors/TeamsManager';
import { MAC_TRAFFIC_LIGHT_INSET_CLASS } from '../window/windowZoom';
import { type BotWorkspaceTarget, buildBotWorkspaceUrl, buildDshEmbeddedPluginUrl } from './pluginViewModel';
import { useDshEmbed } from './useDshEmbed';

export type DshEmbeddedPluginViewProps = {
  isSidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  onNewChat?: () => void;
  updateBadge?: React.ReactNode;
} & (
  | { plugin: DshEmbeddedPluginTarget; onManagePlugins?: () => void; bots?: never }
  | { bots: { target?: BotWorkspaceTarget & { requestId: number }; onShowBots: (target: BotWorkspaceTarget) => void }; plugin?: never; onManagePlugins?: never }
);

export const DshEmbeddedPluginView: React.FC<DshEmbeddedPluginViewProps> = ({
  plugin,
  bots,
  isSidebarCollapsed,
  onToggleSidebar,
  onNewChat,
  onManagePlugins,
  updateBadge,
}) => {
  const t = (key: string) => i18nService.t(key);
  const isMac = window.aster.platform === 'darwin';
  const isWindows = window.aster.platform === 'win32';
  const [adding, setAdding] = useState(false);
  const closePicker = () => setAdding(false);

  const { viewportRef, reload, loadError, loading } = useDshEmbed((url, theme, language) => bots
    ? buildBotWorkspaceUrl(url, { ...bots.target, theme, language })
    : buildDshEmbeddedPluginUrl(url, { panelId: plugin.panelId, panelKind: plugin.panelKind, theme, language }),
    !adding,
  );

  return (
    <div
      data-skin-management-page="true"
      className="relative z-10 flex h-full flex-col bg-background"
    >
      {/* Native Aster Header Strip */}
      <div className="draggable flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
        <div className="flex min-w-0 items-center gap-2.5 h-8">
          {isSidebarCollapsed && !isWindows && (
            <div className={`non-draggable flex items-center gap-1 ${isMac ? MAC_TRAFFIC_LIGHT_INSET_CLASS : ''}`}>
              <button
                type="button"
                onClick={onToggleSidebar}
                aria-label={t('expand')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-surface-raised"
              >
                <SidebarToggleIcon className="h-4 w-4" isCollapsed={true} />
              </button>
              <button
                type="button"
                onClick={onNewChat}
                aria-label={t('newChat')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-surface-raised"
              >
                <ComposeIcon className="h-4 w-4" />
              </button>
              {updateBadge}
            </div>
          )}

          <div className="flex min-w-0 items-center gap-2">
            {bots ? <SidebarBotIcon className="h-[18px] w-[18px] text-secondary" /> : plugin.icon ? (
              <img
                src={plugin.icon}
                alt=""
                className="h-[18px] w-[18px] shrink-0 rounded object-contain"
              />
            ) : (
              <PuzzlePieceIcon className="h-[18px] w-[18px] shrink-0 text-secondary" />
            )}
            <h1 className={`truncate ${MANAGEMENT_PAGE_TITLE_TEXT} font-semibold text-foreground`}>
              {bots ? t('myBots') : plugin.title}
            </h1>
          </div>
        </div>

        <div className="non-draggable flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={reload}
            title={t('dshPluginsEmbeddedReload')}
            aria-label={t('dshPluginsEmbeddedReload')}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-surface-raised hover:text-foreground"
          >
            <ArrowPathIcon className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={bots ? () => setAdding(true) : () => void dshHostService.openEcosystemView()}
            title={t(bots ? 'browseBotTeams' : 'dshPluginsEmbeddedOpenFullView')}
            aria-label={t(bots ? 'browseBotTeams' : 'dshPluginsEmbeddedOpenFullView')}
            className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs text-secondary transition-colors hover:bg-surface-raised hover:text-foreground"
          >
            {bots ? <PlusIcon className="h-4 w-4 shrink-0" /> : <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5 shrink-0" />}
            <span className={bots ? 'font-medium' : 'hidden sm:inline'}>{t(bots ? 'browseBotTeams' : 'dshPluginsEmbeddedOpenFullView')}</span>
          </button>

          {onManagePlugins && (
            <button
              type="button"
              onClick={onManagePlugins}
              title={t('dshPluginsEmbeddedManage')}
              aria-label={t('dshPluginsEmbeddedManage')}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-surface-raised hover:text-foreground"
            >
              <Cog6ToothIcon className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {bots && adding && (
        <Modal onClose={closePicker} onEscape={closePicker} className="mx-5 w-full max-w-[960px] overflow-hidden rounded-2xl border border-border bg-background shadow-xl">
          <div role="dialog" aria-modal="true" aria-label={t('marketplaceAddTitle')} className="max-h-[85vh] overflow-y-auto overscroll-contain p-6">
            <TeamsManager onClose={closePicker} onShowBots={target => {
              closePicker();
              bots.onShowBots(target);
            }} />
          </div>
        </Modal>
      )}

      {/* Chromeless Embedded Plugin Content */}
      <div className="relative flex-1 min-h-0 bg-background">
        <div ref={viewportRef} className="absolute inset-0" />

        {loading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-background">
            <ArrowPathIcon className="h-5 w-5 animate-spin text-secondary" />
            <p className="text-xs text-secondary">{t('dshPluginsEmbeddedLoading')}</p>
          </div>
        )}

        {loadError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-background px-6 text-center">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-amber-400/15 text-amber-600 dark:text-amber-400">
              <ExclamationTriangleIcon className="h-5 w-5" />
            </span>
            <h2 className="mt-3 text-sm font-medium text-foreground">
              {t('dshPluginsEmbeddedLoadFailed')}
            </h2>
            <p className="mt-1 max-w-md text-xs text-secondary">{loadError}</p>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={reload}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-action px-3.5 text-xs font-medium text-action-foreground transition-colors hover:bg-action-hover"
              >
                <ArrowPathIcon className="h-3.5 w-3.5" />
                {t('dshPluginsEmbeddedRetry')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
