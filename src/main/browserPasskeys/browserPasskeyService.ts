import type { WebContents } from '@desktop';

import {
  BrowserPasskeyAction,
  BrowserPasskeyChannel,
  type BrowserPasskeyNotice,
  type BrowserPasskeyRequest,
  BrowserPasskeyStatus,
  parseBrowserPasskeyEvent,
} from '../../shared/browserWebAccess/passkeys';

interface WatchedPage {
  pageId: number;
  webContents: WebContents;
  notice?: BrowserPasskeyNotice;
}

export class BrowserPasskeyService {
  private readonly pages = new Map<WebContents, WatchedPage>();

  constructor(private readonly onChanged: () => void) {}

  watch(webContents: WebContents, pageId: number): void {
    if (this.pages.has(webContents)) return;
    const page: WatchedPage = { pageId, webContents };
    this.pages.set(webContents, page);
    webContents.on('ipc-message', (event, channel, value) => {
      if (channel !== BrowserPasskeyChannel.Event || event.senderFrame !== webContents.mainFrame) return;
      const report = parseBrowserPasskeyEvent(value);
      if (!report) return;
      if (report.status === BrowserPasskeyStatus.Waiting) {
        let origin: string;
        try {
          const url = new URL(webContents.getURL());
          if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
          origin = url.origin;
        } catch { return; }
        page.notice = { ...report, pageId, origin };
      } else if (page.notice?.requestId === report.requestId) {
        page.notice = report.status === BrowserPasskeyStatus.Succeeded
          ? undefined
          : { ...page.notice, status: report.status };
      } else {
        return;
      }
      this.onChanged();
    });
    webContents.on('did-start-navigation', (_event, _url, isInPlace, isMainFrame) => {
      if (isMainFrame && !isInPlace) this.clearPage(page);
    });
    webContents.on('did-navigate', () => this.clearPage(page));
    webContents.on('render-process-gone', () => this.clearPage(page));
    webContents.on('destroyed', () => {
      this.clearPage(page);
      this.pages.delete(webContents);
    });
  }

  getNotice(webContents?: WebContents): BrowserPasskeyNotice | undefined {
    return webContents ? this.pages.get(webContents)?.notice : undefined;
  }

  hasPendingRequest(webContents: WebContents): boolean {
    return this.getNotice(webContents)?.status === BrowserPasskeyStatus.Waiting;
  }

  resolve(webContents: WebContents, request: BrowserPasskeyRequest): void {
    const page = this.pages.get(webContents);
    if (!page?.notice || page.pageId !== request.pageId || page.notice.requestId !== request.requestId) return;
    if (!Object.values(BrowserPasskeyAction).includes(request.action)) return;
    this.cancelPage(page);
    page.notice = request.action === BrowserPasskeyAction.Dismiss
      ? undefined
      : { ...page.notice, status: BrowserPasskeyStatus.Cancelled };
    this.onChanged();
  }

  dispose(): void {
    for (const page of this.pages.values()) this.clearPage(page);
    this.pages.clear();
  }

  private cancelPage(page: WatchedPage): void {
    if (page.notice?.status === BrowserPasskeyStatus.Waiting && !page.webContents.isDestroyed()) {
      page.webContents.send(BrowserPasskeyChannel.Cancel, page.notice.requestId);
    }
  }

  private clearPage(page: WatchedPage): void {
    this.cancelPage(page);
    if (!page.notice) return;
    page.notice = undefined;
    this.onChanged();
  }
}
