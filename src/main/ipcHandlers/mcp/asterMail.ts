import { type BrowserWindow, ipcMain, type IpcMainInvokeEvent } from '@desktop';

import { AsterMailFailure, AsterMailIpc } from '../../../shared/asterMail/constants';
import type { AsterMailActionResult, AsterMailAvailability } from '../../../shared/asterMail/types';
import { AsterMailIntegration,isAsterMailConfirmationReference, isAsterMailConfirmationRequest } from '../../mcp/asterMailIntegration';

export function registerAsterMailHandlers(
  getWindow: () => BrowserWindow | null,
  integration = new AsterMailIntegration(),
): void {
  const isOwner = (event: IpcMainInvokeEvent): boolean => {
    const owner = getWindow()?.webContents;
    return Boolean(owner && event.sender === owner && event.senderFrame === owner.mainFrame);
  };
  const failure = (): AsterMailActionResult => ({ success: false, code: AsterMailFailure.Unavailable });
  ipcMain.handle(AsterMailIpc.Availability, async (event, reference: unknown): Promise<AsterMailAvailability> => {
    if (!isOwner(event) || (reference !== undefined && !isAsterMailConfirmationReference(reference))) return { authorization: false, confirmation: false };
    try {
      return await integration.getAvailability(isAsterMailConfirmationReference(reference) ? {
        confirmationId: reference.confirmationId, toolCallId: reference.toolCallId,
      } : undefined);
    } catch (error) {
      console.error('[AsterMail] Failed to read availability', error);
      return { authorization: false, confirmation: false };
    }
  });
  ipcMain.handle(AsterMailIpc.Authorize, async (event, options: unknown): Promise<AsterMailActionResult> => {
    if (!isOwner(event)) return failure();
    if (options !== undefined && (!options || typeof options !== 'object' || Array.isArray(options)
      || Object.keys(options).some(key => key !== 'allowDelete')
      || ('allowDelete' in options && typeof options.allowDelete !== 'boolean'))) {
      return { success: false, code: AsterMailFailure.InvalidRequest };
    }
    try {
      return await integration.authorize(options ?? undefined);
    } catch (error) {
      console.error('[AsterMail] Authorization failed', error);
      return failure();
    }
  });
  ipcMain.handle(AsterMailIpc.ResolveConfirmation, async (event, request: unknown): Promise<AsterMailActionResult> => {
    if (!isOwner(event)) return failure();
    if (!isAsterMailConfirmationRequest(request)) return { success: false, code: AsterMailFailure.InvalidRequest };
    try {
      return await integration.resolveConfirmation(request);
    } catch (error) {
      console.error('[AsterMail] Confirmation failed', error);
      return failure();
    }
  });
  for (const [channel, action] of [
    [AsterMailIpc.CancelAuthorization, () => integration.cancelAuthorization()],
    [AsterMailIpc.Disconnect, () => integration.disconnect()],
  ] as const) {
    ipcMain.handle(channel, async (event): Promise<AsterMailActionResult> => {
      if (!isOwner(event)) return failure();
      try { return await action(); } catch { return failure(); }
    });
  }
}
