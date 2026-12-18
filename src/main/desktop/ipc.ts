import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import path from 'node:path';

import { BrowserPasskeyChannel } from '../../shared/browserWebAccess/passkeys';
import { BrowserAnnotationGuestChannel } from '../../shared/cowork/browserAnnotations';
import { AppQuitDialogIpc } from '../../shared/dialog/appQuitConfirmation';
import { BrowserCredentialGuestChannel } from '../browserCredentials/credentialLoginProtocol';
import { ManualCredentialCaptureChannel } from '../browserCredentials/manualCredentialCaptureProtocol';
import { Event } from './app';
import { incoming, send } from './transport';
import { type WebContents, webContents } from './windows';
import { decodeWire, encodeWire } from './wire';

export interface IpcMainInvokeEvent extends Event {
  sender: WebContents;
  senderFrame: WebContents['mainFrame'];
  frameId: number;
  processId: number;
}

export interface IpcMainEvent extends IpcMainInvokeEvent {
  reply(channel: string, ...args: unknown[]): void;
}

interface IncomingCall {
  id: number;
  channel: string;
  args: unknown[];
  call?: number;
}

type Handler = (event: IpcMainInvokeEvent, ...args: any[]) => unknown;

// The native WebView authenticates the main frame before forwarding a call.
// Guest views can only send events belonging to their specific preload.
function accepts(sender: WebContents, channel: string): boolean {
  switch (path.basename(sender.preload || '')) {
    case 'preload.js':
    case 'wordPanelPreload.js': return true;
    case 'appQuitConfirmationPreload.js':
      return channel === AppQuitDialogIpc.Ready || channel === AppQuitDialogIpc.Respond;
    case 'agentBrowserCredentialPreload.js':
      return channel === BrowserCredentialGuestChannel.Result || channel === BrowserPasskeyChannel.Event;
    case 'manualCredentialCapturePreload.js':
      return channel === ManualCredentialCaptureChannel.Event || channel === BrowserPasskeyChannel.Event;
    case 'browserAnnotationPreload.js': return channel === BrowserAnnotationGuestChannel.Event;
    default: return false;
  }
}

export class IpcMain extends EventEmitter {
  private readonly handlers = new Map<string, Handler>();

  handle(channel: string, handler: Handler): void {
    if (this.handlers.has(channel)) throw new Error(`IPC handler already registered for ${channel}`);
    this.handlers.set(channel, handler);
  }

  removeHandler(channel: string): void { this.handlers.delete(channel); }

  async dispatch({ id, channel, args, call }: IncomingCall): Promise<void> {
    const sender = webContents.fromId(id);
    if (!sender || !sender.getURL() || !Array.isArray(args) || typeof channel !== 'string'
      || !accepts(sender, channel) || (call !== undefined && !Number.isSafeInteger(call))) return;
    const event: IpcMainEvent = Object.assign(new Event(), {
      sender, senderFrame: sender.mainFrame, frameId: id, processId: sender.getOSProcessId(),
      reply: sender.send.bind(sender),
    });
    try {
      args = args.map(decodeWire);
      if (call === undefined) {
        sender.emit('ipc-message', event, channel, ...args);
        if (channel !== 'error') this.emit(channel, event, ...args);
        return;
      }
      const handler = this.handlers.get(channel);
      if (!handler) throw new Error(`Unknown IPC channel: ${channel}`);
      const value = await handler(event, ...args);
      if (sender.mainFrame === event.senderFrame && !sender.isDestroyed()) {
        send({ type: 'reply', id, call, value: encodeWire(value) });
      }
    } catch (error) {
      if (call === undefined) {
        console.error('[GPUI] IPC listener failed', channel, error);
      } else if (sender.mainFrame === event.senderFrame && !sender.isDestroyed()) {
        send({ type: 'reply', id, call, error: error instanceof Error ? error.message : String(error) });
      }
    }
  }
}

export const ipcMain = new IpcMain();
incoming.on('ipc', (message: IncomingCall) => void ipcMain.dispatch(message));

/** Office file operations transfer a one-shot reply port to their guest. */
class ReplyPort extends EventEmitter {
  private started = false;
  private dispose?: () => void;

  start(): void { this.started = true; }

  transfer(sender: WebContents): string {
    if (!this.started || this.dispose) throw new Error('Invalid message port transfer');
    const nonce = randomUUID();
    const onMessage = (_event: IpcMainEvent, channel: string, data: unknown) => {
      if (channel !== nonce) return;
      this.emit('message', { data });
      this.close();
    };
    const closed = () => this.close();
    sender.on('ipc-message', onMessage);
    sender.once('destroyed', closed);
    sender.once('did-start-loading', closed);
    this.dispose = () => {
      sender.off('ipc-message', onMessage);
      sender.off('destroyed', closed);
      sender.off('did-start-loading', closed);
    };
    return nonce;
  }

  close(): void {
    if (!this.started) return;
    this.started = false;
    this.dispose?.();
    this.dispose = undefined;
    this.emit('close');
  }
}

export class MessageChannelMain {
  readonly port1 = new ReplyPort();
  readonly port2 = { transfer: (sender: WebContents) => this.port1.transfer(sender) };
}
