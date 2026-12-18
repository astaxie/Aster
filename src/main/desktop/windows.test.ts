import { afterEach, expect, test, vi } from 'vitest';

import { ipcMain, MessageChannelMain } from './ipc';
import { incoming, send } from './transport';
import { BrowserWindow, webContents } from './windows';

vi.mock('./transport', async () => {
  const { EventEmitter } = await import('node:events');
  return { send: vi.fn(), request: vi.fn(), incoming: new EventEmitter() };
});

const channel = 'test-only-request';
const url = 'http://localhost:5175/';

afterEach(() => {
  for (const window of BrowserWindow.getAllWindows()) window.destroy();
  ipcMain.removeHandler(channel);
  vi.clearAllMocks();
});

test('the host controls first paint and honors close cancellation', async () => {
  const window = new BrowserWindow({ show: false, width: 400, height: 320 });
  const id = window.id;
  window.once('ready-to-show', () => window.show());
  const loaded = window.loadURL(url);
  expect(window.isVisible()).toBe(false);
  incoming.emit('event', { id, event: 'did-finish-load' });
  await loaded;
  expect(window.isVisible()).toBe(true);
  window.once('close', event => event.preventDefault());
  incoming.emit('event', { id, event: 'close' });
  expect(window.isDestroyed()).toBe(false);
  incoming.emit('event', { id, event: 'close' });
  expect(webContents.fromId(id)).toBeUndefined();
  expect(send).toHaveBeenCalledWith(expect.objectContaining({ type: 'window', action: 'close', id }));
});

test('only the authorized document receives a response to its invocation', async () => {
  const window = new BrowserWindow({ webPreferences: { preload: '/dist-desktop/preload.js' } });
  const guest = new BrowserWindow();
  for (const target of [window, guest]) {
    const loaded = target.loadURL(target === guest ? 'https://example.org' : url);
    incoming.emit('event', { id: target.id, event: 'did-finish-load' });
    await loaded;
  }
  const handler = vi.fn(event => event.sender.id);
  ipcMain.handle(channel, handler);
  const message = { id: window.id, channel, call: 1, args: [] };
  await ipcMain.dispatch({ ...message, id: guest.id });
  expect(handler).not.toHaveBeenCalled();
  await ipcMain.dispatch(message);
  expect(send).toHaveBeenCalledWith({ type: 'reply', id: window.id, call: 1, value: window.id });
  const pending = ipcMain.dispatch({ ...message, call: 2 });
  const reload = window.loadURL(url);
  incoming.emit('event', { id: window.id, event: 'did-finish-load' });
  await Promise.all([pending, reload]);
  expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'reply', call: 2 }));
});

test('a transferred Word port accepts one reply from its owning WebView', async () => {
  const window = new BrowserWindow({ webPreferences: { preload: '/dist-desktop/wordPanelPreload.js' } });
  const loaded = window.loadURL(url);
  incoming.emit('event', { id: window.id, event: 'did-finish-load' });
  await loaded;
  const { port1, port2 } = new MessageChannelMain();
  const reply = vi.fn();
  port1.on('message', reply);
  port1.start();
  window.webContents.postMessage(channel, {}, [port2]);
  const delivery = vi.mocked(send).mock.calls.at(-1)?.[0] as { ports: string[] };
  const response = { id: window.id, channel: delivery.ports[0], args: [true] };
  await ipcMain.dispatch(response);
  await ipcMain.dispatch(response);
  expect(reply).toHaveBeenCalledExactlyOnceWith({ data: true });
});
