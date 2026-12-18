import type { BrowserWindow, Session, WebContents } from '@desktop';

export interface RendererPermissionHandlerOptions {
  session: Session;
  getMainWindow: () => BrowserWindow | null;
  isAdditionalVoiceInputWebContents?: (webContents: WebContents) => boolean;
  isDev: boolean;
  startUrl?: string;
}
