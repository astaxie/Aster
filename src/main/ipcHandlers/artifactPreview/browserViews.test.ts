import { BrowserWindow, ipcMain, webContents } from '@desktop';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { BrowserViewAction } from '../../../shared/artifactPreview/browserView';
import { ArtifactBrowserPartition, ArtifactPreviewIpc } from '../../../shared/artifactPreview/constants';
import { BrowserAnnotationGuestChannel } from '../../../shared/cowork/browserAnnotations';
import { DSH_ECOSYSTEM_PARTITION } from '../../../shared/dshEngine/hostConstants';
import { incoming, send } from '../../desktop/transport';
import { registerArtifactBrowserViews } from './browserViews';

vi.mock('../../desktop/transport', async () => {
  const { EventEmitter } = await import('node:events');
  return { send: vi.fn(), request: vi.fn(), incoming: new EventEmitter() };
});

const origin = 'http://127.0.0.1:48100';
let owner: BrowserWindow;
let call = 0;

beforeEach(async () => {
  owner = new BrowserWindow({ webPreferences: { preload: 'preload.js' } });
  const loaded = owner.loadURL('http://localhost:5175/');
  incoming.emit('event', { id: owner.id, event: 'did-finish-load' });
  await loaded;
  registerArtifactBrowserViews({ getMainWindow: () => owner, getDshOrigin: () => origin, annotationPreload: 'browserAnnotationPreload.js' });
});

afterEach(() => {
  owner.destroy();
  ipcMain.removeHandler(ArtifactPreviewIpc.CreateBrowserView);
  ipcMain.removeHandler(ArtifactPreviewIpc.ControlBrowserView);
  ipcMain.removeHandler(ArtifactPreviewIpc.CaptureBrowserView);
  vi.clearAllMocks();
});

async function invoke(channel: string, ...args: unknown[]) {
  const ticket = ++call;
  await ipcMain.dispatch({ id: owner.id, channel, call: ticket, args });
  const reply = vi.mocked(send).mock.calls.map(([message]) => message as { call?: number; value?: number; error?: string })
    .find(message => message.call === ticket);
  if (reply?.error) throw new Error(reply.error);
  return reply?.value;
}

test('owns the preview across navigation, filters old events and closes it on renderer reload', async () => {
  const id = await invoke(ArtifactPreviewIpc.CreateBrowserView);
  const control = (url: string) => invoke(ArtifactPreviewIpc.ControlBrowserView, id, { action: BrowserViewAction.Navigate, url });
  await control('https://example.org/first');
  expect(send).toHaveBeenCalledWith(expect.objectContaining({
    id, parentId: owner.id, partition: ArtifactBrowserPartition.Default, preload: 'browserAnnotationPreload.js',
  }));
  await control('https://example.org/second');
  incoming.emit('event', { id, navigation: 1, event: 'did-finish-load' });
  expect(webContents.fromId(id!)?.isLoading()).toBe(true);
  incoming.emit('event', { id, navigation: 2, event: 'did-fail-load', error: 'offline' });
  expect(send).toHaveBeenLastCalledWith(expect.objectContaining({
    channel: ArtifactPreviewIpc.BrowserViewEvent, args: [expect.objectContaining({ id, loading: false, error: 'offline' })],
  }));
  await control('https://example.org/third');
  incoming.emit('event', { id, navigation: 3, event: 'did-finish-load' });
  const annotation = { type: 'ready' };
  await ipcMain.dispatch({ id: id!, channel: BrowserAnnotationGuestChannel.Event, args: [annotation] });
  expect(send).toHaveBeenLastCalledWith(expect.objectContaining({
    id: owner.id, channel: ArtifactPreviewIpc.BrowserViewEvent, args: [expect.objectContaining({ id, annotation })],
  }));
  const loaded = owner.loadURL(owner.webContents.getURL());
  incoming.emit('event', { id: owner.id, event: 'did-finish-load' });
  await loaded;
  expect(webContents.fromId(id!)).toBeUndefined();
});

test('restricts embedded DSH panels to the host origin with no annotation preload or capture', async () => {
  const id = await invoke(ArtifactPreviewIpc.CreateBrowserView, { dsh: true });
  const navigate = (url: string) => invoke(ArtifactPreviewIpc.ControlBrowserView, id, { action: BrowserViewAction.Navigate, url });
  await expect(navigate('https://example.org/')).rejects.toThrow('Invalid browser view URL');
  await navigate(`${origin}/?token=one-time#panel`);
  expect(send).toHaveBeenCalledWith(expect.objectContaining({ id, partition: DSH_ECOSYSTEM_PARTITION, preload: undefined }));
  incoming.emit('event', { id, event: 'did-finish-load' });
  expect(send).toHaveBeenLastCalledWith(expect.objectContaining({
    channel: ArtifactPreviewIpc.BrowserViewEvent, args: [expect.objectContaining({ id, url: '' })],
  }));
  await expect(invoke(ArtifactPreviewIpc.CaptureBrowserView, id)).rejects.toThrow('Invalid capture target');
});
