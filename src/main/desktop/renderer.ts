import { WindowGesture } from '../../shared/app/constants';
import { decodeWire, encodeWire } from './wire';

// These bindings live in the initialization script closure, never on the page global.
declare const postToHost: (payload: object) => void;
declare const listenToHost: (callback: (message: HostMessage) => void) => void;

export interface IpcRendererEvent {
  ports: Pick<MessagePort, 'postMessage' | 'close'>[];
  sender: IpcRenderer;
}
type Listener = (event: IpcRendererEvent, ...args: any[]) => void;
interface HostMessage {
  type: string;
  channel: string;
  args: unknown[];
  ports?: string[];
  call: number;
  value?: unknown;
  error?: string;
}
const listeners = new Map<string, Set<Listener>>();
const calls = new Map<number, (message: HostMessage) => void>();
let callId = 0;

function send(channel: string, ...args: unknown[]) {
  postToHost({ channel, args: encodeWire(args) });
}

export function startWindowDrag(): void {
  postToHost({ kind: WindowGesture.DragStart });
}

export interface IpcRenderer {
  send: typeof send;
  invoke(channel: string, ...args: unknown[]): Promise<any>;
  on(channel: string, listener: Listener): this;
  removeListener(channel: string, listener: Listener): this;
}
export const ipcRenderer: IpcRenderer = {
  send,
  invoke(channel, ...args) {
    return new Promise((resolve, reject) => {
      const call = ++callId;
      calls.set(call, ({ error, value }) => error ? reject(new Error(error)) : resolve(value));
      try {
        postToHost({ channel, args: encodeWire(args), call });
      } catch (error) {
        calls.delete(call);
        reject(error);
      }
    });
  },
  on(channel, listener) {
    if (!listeners.has(channel)) listeners.set(channel, new Set());
    listeners.get(channel)!.add(listener);
    return this;
  },
  removeListener(channel, listener) {
    listeners.get(channel)?.delete(listener);
    return this;
  },
};

listenToHost(message => {
  if (message.type === 'reply') {
    calls.get(message.call)?.({ ...message, value: decodeWire(message.value) });
    calls.delete(message.call);
    return;
  }
  const ports = (message.ports ?? []).map(channel => ({
    postMessage: (data: unknown) => send(channel, data),
    close: () => listeners.delete(channel),
  }));
  const event = { ports, sender: ipcRenderer };
  const args = message.args.map(decodeWire);
  for (const listener of listeners.get(message.channel) ?? []) {
    try { listener(event, ...args); }
    catch (error) { console.error('[GPUI] Event listener failed', error); }
  }
});

export const contextBridge = {
  exposeInMainWorld(name: string, value: object) {
    Object.defineProperty(window, name, { value: Object.freeze(value) });
  },
  executeInMainWorld<T extends unknown[]>({ func, args }: { func: (...args: T) => void; args: T }) {
    func(...args);
  },
};
export const webUtils = {
  // Browser Files received via paste/drop have bytes, but no trusted absolute path.
  getPathForFile(file: File) { return (file as File & { path?: string }).path ?? ''; },
};
