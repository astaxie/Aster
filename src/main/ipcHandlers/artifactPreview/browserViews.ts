import { type BrowserWindow, ipcMain, shell, type WebContents, WebContentsView } from '@desktop';

import { BrowserViewAction, type BrowserViewCommand, type BrowserViewEvent } from '../../../shared/artifactPreview/browserView';
import { ArtifactBrowserPartition, ArtifactPreviewIpc } from '../../../shared/artifactPreview/constants';
import { BrowserAnnotationGuestChannel } from '../../../shared/cowork/browserAnnotations';
import { DSH_ECOSYSTEM_PARTITION } from '../../../shared/dshEngine/hostConstants';
import { attachArtifactBrowserWindowOpenHandler } from '../../libs/artifactBrowserWindowOpen';
import { isAllowedDshEmbedWebviewUrl } from '../dshHost/pluginClassification';

interface BrowserViewDeps {
  getMainWindow(): BrowserWindow | null;
  getDshOrigin(): string | null | undefined;
  annotationPreload: string;
}

function openExternal(url: string): void {
  if (/^https?:\/\//i.test(url)) {
    void shell.openExternal(url).catch(error => console.warn('[BrowserView] Failed to open external link', error));
  }
}

function createView(owner: BrowserWindow, deps: BrowserViewDeps, dsh: boolean) {
  const view = new WebContentsView({
    webPreferences: dsh
      ? { partition: DSH_ECOSYSTEM_PARTITION }
      : { partition: ArtifactBrowserPartition.Default, preload: deps.annotationPreload },
  });
  const page = view.webContents;
  const history = page.navigationHistory;
  const host = owner.webContents;
  view.setVisible(false);
  owner.contentView.addChildView(view);

  const isAllowed = (url: string) => dsh
    ? isAllowedDshEmbedWebviewUrl(url, deps.getDshOrigin())
    : /^(https?|file):\/\//i.test(url) || url === 'about:blank';
  page.on('will-navigate', (event, url: string) => {
    if (isAllowed(url) && (!/^file:/i.test(url) || /^file:/i.test(page.getURL()))) return;
    event.preventDefault();
    if (dsh) openExternal(url);
  });
  if (dsh) {
    page.setWindowOpenHandler(({ url }) => {
      openExternal(url);
      return { action: 'deny' };
    });
  } else {
    attachArtifactBrowserWindowOpenHandler(host, page);
    page.on('ipc-message', (_event, channel, annotation) => {
      if (channel === BrowserAnnotationGuestChannel.Event) publish({ annotation });
    });
  }

  let failure: string | undefined;
  let timeout: NodeJS.Timeout | undefined;
  function publish(extra?: Pick<BrowserViewEvent, 'error' | 'annotation'>): void {
    const event: BrowserViewEvent = {
      id: page.id,
      url: dsh ? '' : page.getURL(),
      error: failure,
      title: page.getTitle(),
      loading: page.isLoading(),
      canGoBack: history.canGoBack(),
      canGoForward: history.canGoForward(),
      ...extra,
    };
    host.send(ArtifactPreviewIpc.BrowserViewEvent, event);
  }
  page.on('did-start-loading', () => {
    failure = undefined;
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      failure = 'Navigation timed out';
      page.stop();
    }, 60_000);
    publish();
  });
  page.once('destroyed', () => clearTimeout(timeout));
  page.on('did-stop-loading', () => {
    clearTimeout(timeout);
    publish();
  });
  page.on('page-title-updated', () => publish());
  page.on('did-fail-load', (_event, _code, error) => { failure = error; });
  // GPUI creates a fresh system WebView on each document navigation.
  page.on('did-finish-load', () => page.setZoomFactor(page.getZoomFactor()));

  let dshDocument: string | undefined;
  let pendingHash: string | undefined;
  function syncHash() {
    if (pendingHash === undefined || page.isLoading()) return;
    const hash = pendingHash;
    pendingHash = undefined;
    void page.executeJavaScript(`location.hash = ${JSON.stringify(hash)}`).catch(error => {
      if (!page.isDestroyed()) console.warn('[BrowserView] Failed to update DSH panel', error);
    });
  }
  if (dsh) page.on('did-finish-load', syncHash);

  function control(command: BrowserViewCommand): void {
    switch (command.action) {
      case BrowserViewAction.Layout: {
        const { x, y, width, height } = command.bounds;
        if (![x, y, width, height].every(Number.isFinite)) throw new Error('Invalid view bounds');
        const scale = host.getZoomFactor();
        view.setBounds({
          x: Math.round(x * scale), y: Math.round(y * scale),
          width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)),
        });
        view.setVisible(command.visible && width > 0 && height > 0);
        break;
      }
      case BrowserViewAction.Navigate:
        if (!isAllowed(command.url)) throw new Error('Invalid browser view URL');
        if (dsh) {
          const target = new URL(command.url);
          const documentUrl = target.href.split('#')[0];
          if (dshDocument === documentUrl && !failure) {
            pendingHash = target.hash;
            syncHash();
            break;
          }
          dshDocument = documentUrl;
          pendingHash = undefined;
        }
        void page.loadURL(command.url, { httpReferrer: command.referrer }).catch(error => {
          if (error.code !== 'ERR_ABORTED' && !failure && !page.isDestroyed()) publish({ error: error.message });
        });
        break;
      case BrowserViewAction.Zoom: page.setZoomFactor(command.factor); break;
      case BrowserViewAction.Back: history.goBack(); break;
      case BrowserViewAction.Forward: history.goForward(); break;
      case BrowserViewAction.Reload: page.reload(); break;
      case BrowserViewAction.Stop: page.stop(); break;
      case BrowserViewAction.Close: view.destroy(); break;
      case BrowserViewAction.Annotate:
        if (!dsh) page.send(BrowserAnnotationGuestChannel.Command, command.command);
        break;
    }
  }
  return { view, control, dsh };
}

export function registerArtifactBrowserViews(deps: BrowserViewDeps): void {
  const views = new Map<number, ReturnType<typeof createView>>();
  function requireOwner(sender: WebContents): BrowserWindow {
    const owner = deps.getMainWindow();
    if (!owner || owner.isDestroyed() || owner.webContents !== sender) throw new Error('Invalid browser view owner');
    return owner;
  }
  function closeViews() {
    for (const { view } of views.values()) view.destroy();
  }
  ipcMain.handle(ArtifactPreviewIpc.CreateBrowserView, ({ sender }, options?: { dsh: true }) => {
    const owner = requireOwner(sender);
    const entry = createView(owner, deps, options?.dsh === true);
    if (!views.size) {
      sender.once('did-start-loading', closeViews);
      sender.once('destroyed', closeViews);
    }
    const { view } = entry;
    views.set(view.id, entry);
    view.once('closed', () => {
      views.delete(view.id);
      owner.contentView.removeChildView(view);
      if (!views.size) {
        sender.off('did-start-loading', closeViews);
        sender.off('destroyed', closeViews);
      }
    });
    return view.id;
  });
  ipcMain.handle(ArtifactPreviewIpc.ControlBrowserView, ({ sender }, id: number, command: BrowserViewCommand) => {
    const owner = requireOwner(sender);
    const entry = views.get(id);
    if (entry?.view.owner === owner) entry.control(command);
  });
  ipcMain.handle(ArtifactPreviewIpc.CaptureBrowserView, async ({ sender }, id: number) => {
    const owner = requireOwner(sender);
    const entry = views.get(id);
    if (!entry || entry.view.owner !== owner || entry.dsh) throw new Error('Invalid capture target');
    const page = entry.view.webContents;
    const frame = page.mainFrame;
    const image = await page.capturePage();
    if (image.isEmpty() || page.isDestroyed() || page.mainFrame !== frame || entry.view.owner !== owner) {
      throw new Error('Browser view capture unavailable');
    }
    return { dataUrl: image.toDataURL(), ...image.getSize() };
  });
}
