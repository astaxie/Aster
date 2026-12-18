import { OpenClawEnginePhase } from '@shared/openclawEngine/constants';
import { useEffect, useState } from 'react';

import { dshHostService } from '@/services/dshHost';
import { i18nService, type LanguageType } from '@/services/i18n';
import { useBrowserView } from '@/services/useBrowserView';

const readDocumentTheme = (): 'light' | 'dark' =>
  typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
    ? 'dark'
    : 'light';

export function useDshEmbed(
  buildUrl: (baseUrl: string, theme: 'light' | 'dark', language: LanguageType) => string,
  visible = true,
) {
  const [theme, setTheme] = useState(readDocumentTheme);
  const [language, setLanguage] = useState(() => i18nService.getLanguage());
  const [baseUrl, setBaseUrl] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState<string>();
  const { viewportRef, loading, failed } = useBrowserView({
    dsh: true,
    url: baseUrl && buildUrl(baseUrl, theme, language),
    visible,
  });

  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(readDocumentTheme()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    const unsubscribe = i18nService.subscribe(() => setLanguage(i18nService.getLanguage()));
    // A new host gets a new URL. Check it after startup, not on every
    // transient socket disconnect, so a reconnect keeps the open chat.
    const unsubscribeEngine = window.aster.openclaw?.engine?.onProgress(status => {
      if (status.phase === OpenClawEnginePhase.Running) setAttempt(previous => previous + 1);
    });
    return () => {
      unsubscribe();
      unsubscribeEngine?.();
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const response = await dshHostService.getWebUrl();
        if (cancelled) return;
        if (!response.ok || !response.url) {
          setLoadError(response.error || i18nService.t('dshPluginsEmbeddedHostUnavailable'));
          return;
        }
        setLoadError(undefined);
        setBaseUrl(response.url);
      } catch {
        if (!cancelled) setLoadError(i18nService.t('dshPluginsEmbeddedHostUnavailable'));
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [attempt]);

  const reload = () => {
    setBaseUrl(undefined);
    setLoadError(undefined);
    setAttempt(previous => previous + 1);
  };

  return {
    viewportRef,
    reload,
    loadError: failed ? i18nService.t('dshPluginsEmbeddedLoadFailed') : loadError,
    loading: !loadError && (!baseUrl || loading),
  };
}
