import type { BrowserWindow, IpcMainInvokeEvent } from '@desktop';
import { beforeEach, expect, test, vi } from 'vitest';

import { AsterMailAction, AsterMailFailure, AsterMailIpc } from '../../../shared/asterMail/constants';
import { registerAsterMailHandlers } from './asterMail';

const handlers = vi.hoisted(() => new Map<string, (event: IpcMainInvokeEvent, input?: unknown) => Promise<unknown>>());
vi.mock('@desktop', () => ({ ipcMain: { handle: (channel: string, handler: (event: IpcMainInvokeEvent, input?: unknown) => Promise<unknown>) => handlers.set(channel, handler) } }));

const owner = { mainFrame: {} };
const window = { webContents: owner } as unknown as BrowserWindow;
const event = { sender: owner, senderFrame: owner.mainFrame } as IpcMainInvokeEvent;
beforeEach(() => { handlers.clear(); registerAsterMailHandlers(() => window); });

test('the real IPC reports unavailable capabilities until the provider is installed', async () => {
  expect(await handlers.get(AsterMailIpc.Availability)!(event)).toEqual({ authorization: false, confirmation: false });
  expect(await handlers.get(AsterMailIpc.Authorize)!(event)).toEqual({ success: false, code: AsterMailFailure.NotReady });
  expect(await handlers.get(AsterMailIpc.ResolveConfirmation)!(event, { messageId: 'message', toolCallId: 'call', confirmationId: 'confirmation', action: AsterMailAction.Confirm }))
    .toEqual({ success: false, code: AsterMailFailure.NotReady });
});

test('does not expose authorization or actions to another window or a child frame', async () => {
  for (const caller of [{ sender: {}, senderFrame: owner.mainFrame }, { sender: owner, senderFrame: {} }]) {
    expect(await handlers.get(AsterMailIpc.Authorize)!(caller as IpcMainInvokeEvent)).toEqual({ success: false, code: AsterMailFailure.Unavailable });
    expect(await handlers.get(AsterMailIpc.CancelAuthorization)!(caller as IpcMainInvokeEvent)).toEqual({ success: false, code: AsterMailFailure.Unavailable });
    expect(await handlers.get(AsterMailIpc.Disconnect)!(caller as IpcMainInvokeEvent)).toEqual({ success: false, code: AsterMailFailure.Unavailable });
  }
  expect(await handlers.get(AsterMailIpc.ResolveConfirmation)!(event, { action: AsterMailAction.Confirm }))
    .toEqual({ success: false, code: AsterMailFailure.InvalidRequest });
});
