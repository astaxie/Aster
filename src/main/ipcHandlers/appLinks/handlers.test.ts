import { beforeEach, describe, expect, test, vi } from 'vitest';

import { AppIpcChannel } from '../../../shared/app/constants';
import { isAppProtocolArg, registerAppLinkHandlers } from './handlers';

const handlers = vi.hoisted(() => new Map<string, (event: { sender: object }, id?: number) => unknown>());
vi.mock('@desktop', () => ({ ipcMain: { handle: handlers.set.bind(handlers) } }));

describe('desktop prompt links', () => {
  const send = vi.fn();
  const sender = { send };
  const get = () => handlers.get(AppIpcChannel.GetLinkedPrompt)!({ sender });
  const acknowledge = (id: number) => handlers.get(AppIpcChannel.AcknowledgeLinkedPrompt)!({ sender }, id);
  let accept: ReturnType<typeof registerAppLinkHandlers>;
  let ready: boolean;

  beforeEach(() => {
    ready = true;
    send.mockClear();
    accept = registerAppLinkHandlers({ getTarget: () => ready ? sender : null });
  });

  test('delivers the original text after a cold launch and only to the main window', () => {
    ready = false;
    const text = '中文 + 20% & #1\nhttps://example.org/?a=1&b=%20 📝';
    const url = `aster://open?prompt=${encodeURIComponent(text)}`;
    expect(['node', 'desktop-entry.cjs', url].find(isAppProtocolArg)).toBe(url);
    expect(accept(url)).toBe(true);
    expect(send).not.toHaveBeenCalled();
    ready = true;
    expect(handlers.get(AppIpcChannel.GetLinkedPrompt)!({ sender: {} })).toBeNull();
    expect(get()).toEqual({ id: 1, text });
    acknowledge(1);
    expect(get()).toBeNull();
  });

  test('a delayed acknowledgement cannot clear a newer selection', () => {
    expect(accept('aster://open?prompt=one')).toBe(true);
    expect(accept('ASTER://OPEN/?prompt=two+words')).toBe(true);
    expect(send).toHaveBeenCalledWith(AppIpcChannel.LinkedPromptAvailable);
    acknowledge(1);
    expect(get()).toEqual({ id: 2, text: 'two words' });
    expect(accept('aster://')).toBe(true);
    expect(accept('aster://open/')).toBe(true);
    expect(get()).toEqual({ id: 2, text: 'two words' });
  });

  test('leaves OAuth callbacks, unrelated routes and malformed drafts out of the prompt inbox', () => {
    for (const url of [
      'aster://auth/callback?code=code&state=state', 'https://open?prompt=hello', 'aster://open.evil?prompt=hello',
      'aster://open?prompt=%20', 'aster://open?prompt=%00', 'aster://open?prompt=%EA',
      'aster://open?prompt=first&prompt=second', 'aster://open?prompt=first&send=true',
      'aster://open?prompt=' + 'x'.repeat(8192),
    ]) expect(accept(url)).toBe(false);
    expect(get()).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });
});
