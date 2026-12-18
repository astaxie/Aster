import { EventEmitter } from 'node:events';

import { describe, expect, test, vi } from 'vitest';

import {
  BrowserPasskeyAction,
  BrowserPasskeyChannel,
  BrowserPasskeyStatus,
} from '../../shared/browserWebAccess/passkeys';
import { BrowserPasskeyService } from './browserPasskeyService';

const setup = () => {
  const frame = {};
  const contents = Object.assign(new EventEmitter(), {
    mainFrame: frame,
    getURL: () => 'https://example.com/login?secret=not-for-the-ui',
    isDestroyed: () => false,
    send: vi.fn(),
  });
  const webContents = contents as unknown as Desktop.WebContents;
  const changed = vi.fn();
  const service = new BrowserPasskeyService(changed);
  service.watch(webContents, 1);
  const report = (requestId: string, status: BrowserPasskeyStatus) => contents.emit(
    'ipc-message', { senderFrame: frame }, BrowserPasskeyChannel.Event, { requestId, status },
  );
  return { service, contents, webContents, report, changed };
};

describe('browser passkey lifecycle', () => {
  test('page teardown stays silent when there is no passkey notice', () => {
    const { service, contents, webContents, report, changed } = setup();
    contents.emit('did-navigate');
    expect(changed).not.toHaveBeenCalled();
    report('pending', BrowserPasskeyStatus.Waiting);
    expect(service.hasPendingRequest(webContents)).toBe(true);
    contents.emit('did-navigate');
    expect(service.hasPendingRequest(webContents)).toBe(false);
    expect(changed).toHaveBeenCalledTimes(2);
    contents.emit('destroyed');
    expect(changed).toHaveBeenCalledTimes(2);
    service.dispose();
  });

  test('isolates request identity and rejects subframe status messages', () => {
    const { service, webContents, contents, report } = setup();
    contents.emit('ipc-message', { senderFrame: {} }, BrowserPasskeyChannel.Event, {
      requestId: 'spoof', status: BrowserPasskeyStatus.Waiting,
    });
    expect(service.getNotice(webContents)).toBeUndefined();
    report('old', BrowserPasskeyStatus.Waiting);
    report('new', BrowserPasskeyStatus.Waiting);
    report('old', BrowserPasskeyStatus.Succeeded);
    expect(service.getNotice(webContents)).toEqual({
      requestId: 'new', pageId: 1, origin: 'https://example.com', status: BrowserPasskeyStatus.Waiting,
    });
    service.resolve(webContents, { pageId: 1, requestId: 'old', action: BrowserPasskeyAction.Cancel });
    expect(contents.send).not.toHaveBeenCalled();
    service.resolve(webContents, { pageId: 2, requestId: 'new', action: BrowserPasskeyAction.Cancel });
    expect(contents.send).not.toHaveBeenCalled();
    service.resolve(webContents, { pageId: 1, requestId: 'new', action: BrowserPasskeyAction.Cancel });
    expect(contents.send).toHaveBeenCalledWith(BrowserPasskeyChannel.Cancel, 'new');
    expect(service.getNotice(webContents)?.status).toBe(BrowserPasskeyStatus.Cancelled);
    service.dispose();
  });

  test('clears successful and navigated requests and ignores late completion', () => {
    const { service, webContents, contents, report } = setup();
    report('one', BrowserPasskeyStatus.Waiting);
    report('one', BrowserPasskeyStatus.Succeeded);
    expect(service.getNotice(webContents)).toBeUndefined();
    report('two', BrowserPasskeyStatus.Waiting);
    contents.emit('did-start-navigation', {}, 'https://other.example', false, true);
    expect(contents.send).toHaveBeenCalledWith(BrowserPasskeyChannel.Cancel, 'two');
    report('two', BrowserPasskeyStatus.Failed);
    expect(service.getNotice(webContents)).toBeUndefined();
    service.dispose();
  });

  test('dismissal aborts a pending request without allowing its rejection to restore the banner', () => {
    const { service, webContents, contents, report } = setup();
    report('one', BrowserPasskeyStatus.Waiting);
    service.resolve(webContents, { pageId: 1, requestId: 'one', action: BrowserPasskeyAction.Dismiss });
    report('one', BrowserPasskeyStatus.Cancelled);
    expect(contents.send).toHaveBeenCalledWith(BrowserPasskeyChannel.Cancel, 'one');
    expect(service.getNotice(webContents)).toBeUndefined();
    service.dispose();
  });
});
