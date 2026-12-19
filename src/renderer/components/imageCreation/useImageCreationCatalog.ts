import { useCallback, useEffect, useRef, useState } from 'react';

import { ImageCreation, type ImageCreationCatalog } from '../../../shared/imageCreation/constants';
import { ConfigServiceEvent } from '../../services/config';

let cachedCatalog: ImageCreationCatalog | null = null;

export function useImageCreationCatalog(active = true) {
  const [catalog, setCatalog] = useState<ImageCreationCatalog | null>(() => cachedCatalog);
  const [failed, setFailed] = useState(false);
  const sequence = useRef(0);
  const load = useCallback(async () => {
    const request = ++sequence.current;
    try {
      const result = await window.aster.imageCreation.getCatalog();
      if (sequence.current === request) { cachedCatalog = result; setCatalog(result); setFailed(false); }
    } catch (error) {
      console.warn('[ImageCreation] Could not load examples:', error);
      if (sequence.current === request) setFailed(true);
    }
  }, []);
  useEffect(() => {
    const configChanged = () => {
      sequence.current++;
      cachedCatalog = null;
      setCatalog(null);
      setFailed(false);
      if (active) void load();
    };
    window.addEventListener(ConfigServiceEvent.Updated, configChanged);
    return () => window.removeEventListener(ConfigServiceEvent.Updated, configChanged);
  }, [active, load]);
  useEffect(() => {
    if (!active) return;
    void load();
    const refresh = () => { void load(); };
    const invalidate = () => { sequence.current++; };
    const timer = window.setInterval(refresh, ImageCreation.RefreshMs);
    window.addEventListener('focus', refresh);
    return () => {
      invalidate();
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [active, load]);
  return { catalog, failed, retry: load };
}
