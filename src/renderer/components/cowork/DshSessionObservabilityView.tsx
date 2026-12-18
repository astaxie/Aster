import { ArrowPathIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import React from 'react';

import { i18nService } from '@/services/i18n';

import { useDshEmbed } from '../dsh/useDshEmbed';
import {
  buildDshSessionViewUrl,
  type DshSessionObservabilityViewId,
} from './sessionObservability';

export interface DshSessionObservabilityViewProps {
  dshSessionId: string;
  view: DshSessionObservabilityViewId;
  visible: boolean;
  onReturnToChat: () => void;
}

export const DshSessionObservabilityView: React.FC<DshSessionObservabilityViewProps> = ({
  dshSessionId,
  view,
  visible,
  onReturnToChat,
}) => {
  const t = (key: string) => i18nService.t(key);
  const { viewportRef, reload, loadError, loading } = useDshEmbed((url, theme, language) =>
    buildDshSessionViewUrl(url, { sessionId: dshSessionId, view, theme, language }), visible,
  );

  return (
    <div
      data-session-observability-view={view}
      aria-hidden={!visible}
      className={`absolute inset-0 bg-background ${
        visible ? 'z-20 visible opacity-100' : '-z-10 invisible pointer-events-none opacity-0'
      }`}
    >
      <div ref={viewportRef} className="absolute inset-0" />

      {visible && loading && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-background">
          <ArrowPathIcon className="h-5 w-5 animate-spin text-secondary" />
          <p className="text-xs text-secondary">{t('coworkSessionObservabilityLoading')}</p>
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
            <button
              type="button"
              onClick={onReturnToChat}
              className="inline-flex h-8 items-center rounded-lg border border-border bg-surface px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-raised"
            >
              {t('coworkSessionObservabilityReturnToChat')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default DshSessionObservabilityView;
