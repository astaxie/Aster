import {
  BrowserViewAction,
  type BrowserViewCommand,
  type BrowserViewEvent,
} from '@shared/artifactPreview/browserView';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

interface BrowserViewOptions {
  url?: string;
  visible: boolean;
  dsh?: boolean;
  referrer?: string;
  zoom?: number;
  onEvent?: (event: BrowserViewEvent) => void;
}

function closeBrowserView(id: number) {
  void window.aster.artifact.controlBrowserView(id, { action: BrowserViewAction.Close }).catch(() => {
    // The parent window may already have disposed of its child views.
  });
}

export function useBrowserView({ url, visible, dsh, referrer, zoom = 1, onEvent }: BrowserViewOptions) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [id, setId] = useState<number>();
  const [state, setState] = useState<BrowserViewEvent>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const eventHandler = useRef(onEvent);
  const lastUrl = useRef('');
  const visibleLayout = useRef<Promise<boolean>>();
  const enabled = Boolean(url);
  const loading = enabled && !failed && (!state || state.loading);

  useLayoutEffect(() => { eventHandler.current = onEvent; }, [onEvent]);

  useEffect(() => {
    setFailed(false);
    setState(undefined);
    setId(undefined);
    lastUrl.current = '';
    if (!enabled) return;
    let disposed = false;
    let viewId: number | undefined;
    const api = window.aster.artifact;
    const unsubscribe = api.onBrowserViewEvent(event => {
      if (event.id !== viewId) return;
      if (!event.annotation) {
        if (!dsh && event.url && !event.loading && !event.error) lastUrl.current = event.url;
        setFailed(Boolean(event.error));
        setState(event);
      }
      eventHandler.current?.(event);
    });
    void api.createBrowserView(dsh ? { dsh: true } : undefined).then(created => {
      if (disposed) {
        closeBrowserView(created);
        return;
      }
      viewId = created;
      setId(created);
    }).catch(() => { if (!disposed) setFailed(true); });
    return () => {
      disposed = true;
      unsubscribe();
      if (viewId !== undefined) closeBrowserView(viewId);
    };
  }, [enabled, dsh, retry]);

  const send = useCallback((command: BrowserViewCommand) => {
    if (id === undefined) {
      if (command.action === BrowserViewAction.Reload) setRetry(previous => previous + 1);
      return;
    }
    void window.aster.artifact.controlBrowserView(id, command).catch(() => {
      if (command.action === BrowserViewAction.Navigate && command.url === lastUrl.current) {
        setFailed(true);
      }
    });
  }, [id]);

  const capture = useCallback(async () => {
    const layout = visibleLayout.current;
    if (id === undefined || !layout || !await layout || layout !== visibleLayout.current) {
      throw new Error('Browser view unavailable');
    }
    return window.aster.artifact.captureBrowserView(id);
  }, [id]);

  useLayoutEffect(() => {
    const element = viewportRef.current;
    if (!element || id === undefined || !enabled) return;
    let frame: number | undefined;
    let previous = '';
    const clip = element.closest('[data-browser-clip]');
    const sync = () => {
      frame = undefined;
      const rect = element.getBoundingClientRect();
      const container = clip?.getBoundingClientRect();
      const x = Math.max(0, rect.left, container?.left ?? 0);
      const y = Math.max(0, rect.top, container?.top ?? 0);
      const width = Math.max(0, Math.min(rect.right, container?.right ?? window.innerWidth, window.innerWidth) - x);
      const height = Math.max(0, Math.min(rect.bottom, container?.bottom ?? window.innerHeight, window.innerHeight) - y);
      const show = visible && !failed && width >= 2 && height >= 2
        && element.contains(document.elementFromPoint(x + width / 2, y + height / 2));
      const key = [show, x, y, width, height].join(',');
      if (key === previous) return;
      previous = key;
      visibleLayout.current = window.aster.artifact.controlBrowserView(id, {
        action: BrowserViewAction.Layout,
        visible: show,
        bounds: { x, y, width, height },
      }).then(() => show, () => false);
    };
    sync();
    if (!visible || failed) return;
    const schedule = () => {
      if (frame === undefined) frame = window.requestAnimationFrame(sync);
    };
    const resize = new ResizeObserver(schedule);
    resize.observe(element);
    if (clip) resize.observe(clip);
    const mutations = new MutationObserver(schedule);
    mutations.observe(document.body, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'aria-hidden', 'open'],
    });
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    return () => {
      visibleLayout.current = undefined;
      resize.disconnect();
      mutations.disconnect();
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
      if (frame !== undefined) window.cancelAnimationFrame(frame);
    };
  // The loading overlay can cover the viewport at creation. Recheck when
  // React removes it, even if the WebView is throttling animation frames.
  }, [enabled, failed, id, visible, loading]);

  useEffect(() => {
    if (id === undefined || !url || url === lastUrl.current) return;
    const initial = !lastUrl.current;
    lastUrl.current = url;
    setFailed(false);
    send({ action: BrowserViewAction.Navigate, url, referrer: initial ? referrer : undefined });
  }, [id, url, referrer, send]);

  useEffect(() => {
    if (id !== undefined) send({ action: BrowserViewAction.Zoom, factor: zoom });
  }, [id, send, zoom]);

  return { id, viewportRef, state, send, capture, failed, loading };
}
