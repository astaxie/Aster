import type { LinkedPrompt } from '@shared/app/constants';
import React, { useEffect, useState } from 'react';

import { i18nService } from '../services/i18n';
import { store } from '../store';
import AgentConfirmDialog from './agent/AgentConfirmDialog';
import { AgentConfirmDialogVariant } from './agent/constants';

function hasDraftConflict(text: string): boolean {
  const { cowork } = store.getState();
  const draft = cowork.draftPrompts.__home__;
  return Boolean((draft && draft !== text)
    || cowork.draftAttachments.__home__?.length
    || cowork.draftSelectedTextSnippets.__home__?.length
    || cowork.draftBrowserAnnotationBatches.__home__?.length);
}

/** Mounted in the signed-in workspace so a cold launch can wait for login. */
const LinkedPromptHost: React.FC<{ onOpen: (text: string) => void }> = ({ onOpen }) => {
  const [conflict, setConflict] = useState<LinkedPrompt | null>(null);

  useEffect(() => {
    const links = window.aster.linkedPrompt;
    if (!links) return;
    let active = true;
    let latestId = 0;
    const receive = async () => {
      try {
        const request = await links.getPending();
        if (!active || !request || request.id <= latestId) return;
        latestId = request.id;
        if (hasDraftConflict(request.text)) {
          setConflict(request);
          return;
        }
        setConflict(null);
        onOpen(request.text);
        await links.acknowledge(request.id);
      } catch (error) {
        console.warn('[LinkedPrompt] Could not load the linked draft', error);
      }
    };
    const unsubscribe = links.onAvailable(() => void receive());
    void receive();
    return () => {
      active = false;
      unsubscribe();
    };
  }, [onOpen]);

  if (!conflict) return null;
  const resolve = (replace: boolean) => {
    if (replace) onOpen(conflict.text);
    setConflict(null);
    void window.aster.linkedPrompt.acknowledge(conflict.id).catch(error => {
      console.warn('[LinkedPrompt] Could not acknowledge the linked draft', error);
    });
  };
  return (
    <AgentConfirmDialog
      variant={AgentConfirmDialogVariant.Unsaved}
      title={i18nService.t('linkedPromptReplaceTitle')}
      message={i18nService.t('linkedPromptReplaceMessage')}
      cancelLabel={i18nService.t('linkedPromptKeep')}
      confirmLabel={i18nService.t('linkedPromptReplace')}
      onCancel={() => resolve(false)}
      onConfirm={() => resolve(true)}
    />
  );
};

export default LinkedPromptHost;
