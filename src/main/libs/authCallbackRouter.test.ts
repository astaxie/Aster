import { describe, expect, test } from 'vitest';

import { AuthIpcChannel } from '../../shared/auth/constants';
import { AuthCallbackRouter, type AuthCallbackTarget } from './authCallbackRouter';

function createTarget(): {
  target: AuthCallbackTarget;
  sent: Array<{ channel: string; payload: { code: string } }>;
} {
  const sent: Array<{ channel: string; payload: { code: string } }> = [];
  return {
    sent,
    target: {
      isDestroyed: () => false,
      send: (channel, payload) => {
        sent.push({ channel, payload });
      },
    },
  };
}

describe('AuthCallbackRouter', () => {
  test('only accepts the current sign-in state once', () => {
    const { target, sent } = createTarget();
    const router = new AuthCallbackRouter({ getTarget: () => target });
    router.markListenerReadyAndConsumePending();
    const stale = router.beginDeepLink();
    const current = router.beginDeepLink();
    router.handleDeepLink('aster://auth/callback?code=unsolicited');
    router.handleDeepLink(`aster://auth/callback?code=old&state=${stale}`);
    router.handleDeepLink(`aster://auth/callback?code=new&state=${current}`);
    router.handleDeepLink(`aster://auth/callback?code=duplicate&state=${current}`);
    expect(sent).toEqual([{ channel: AuthIpcChannel.Callback, payload: { code: 'new' } }]);
  });

  test('ignores callbacks addressed to another installed app', () => {
    const { target } = createTarget();
    const router = new AuthCallbackRouter({ getTarget: () => target });
    router.handleDeepLink(`another-app://auth/callback?code=other-app&state=${router.beginDeepLink()}`);
    expect(router.markListenerReadyAndConsumePending()).toBeNull();
  });

  test('cancel discards buffered and late callbacks until the next login', () => {
    const { target, sent } = createTarget();
    let allowed = true;
    const router = new AuthCallbackRouter({ getTarget: () => target, acceptsCallback: () => allowed });
    router.handleAuthCode('buffered');
    allowed = false;
    router.clearPending();
    expect(router.markListenerReadyAndConsumePending()).toBeNull();
    router.handleDeepLink(`aster://auth/callback?code=late&state=${router.beginDeepLink()}`);
    expect(sent).toEqual([]);
    allowed = true;
    router.handleAuthCode('new-attempt');
    expect(sent).toEqual([{ channel: AuthIpcChannel.Callback, payload: { code: 'new-attempt' } }]);
  });

  test('sends callback immediately when renderer listener is ready', () => {
    const { target, sent } = createTarget();
    const router = new AuthCallbackRouter({ getTarget: () => target });

    expect(router.markListenerReadyAndConsumePending()).toBeNull();
    router.handleDeepLink(`aster://auth/callback?code=ready-code&state=${router.beginDeepLink()}`);

    expect(sent).toEqual([
      { channel: AuthIpcChannel.Callback, payload: { code: 'ready-code' } },
    ]);
  });

  test('buffers callback until renderer listener becomes ready', () => {
    const { target, sent } = createTarget();
    const router = new AuthCallbackRouter({ getTarget: () => target });

    router.handleDeepLink(`aster://auth/callback?code=pending-code&state=${router.beginDeepLink()}`);

    expect(sent).toEqual([]);
    expect(router.markListenerReadyAndConsumePending()).toBe('pending-code');
    expect(router.markListenerReadyAndConsumePending()).toBeNull();
  });

  test('direct auth code delivery uses the same ready listener path', () => {
    const { target, sent } = createTarget();
    const router = new AuthCallbackRouter({ getTarget: () => target });

    router.markListenerReadyAndConsumePending();
    router.handleAuthCode('local-code');

    expect(sent).toEqual([
      { channel: AuthIpcChannel.Callback, payload: { code: 'local-code' } },
    ]);
  });

  test('direct auth code delivery buffers before renderer listener is ready', () => {
    const { target, sent } = createTarget();
    const router = new AuthCallbackRouter({ getTarget: () => target });

    router.handleAuthCode('local-pending-code');

    expect(sent).toEqual([]);
    expect(router.markListenerReadyAndConsumePending()).toBe('local-pending-code');
  });

  test('keeps renderer listener ready for child frame artifact loads', () => {
    const { target, sent } = createTarget();
    const router = new AuthCallbackRouter({ getTarget: () => target });

    router.markListenerReadyAndConsumePending();
    router.handleNavigationStarted({ isMainFrame: false, isInPlace: false });
    router.handleDeepLink(`aster://auth/callback?code=iframe-code&state=${router.beginDeepLink()}`);

    expect(sent).toEqual([
      { channel: AuthIpcChannel.Callback, payload: { code: 'iframe-code' } },
    ]);
  });

  test('marks renderer unavailable for main frame document navigation', () => {
    const { target, sent } = createTarget();
    const router = new AuthCallbackRouter({ getTarget: () => target });

    router.markListenerReadyAndConsumePending();
    router.handleNavigationStarted({ isMainFrame: true, isInPlace: false });
    router.handleDeepLink(`aster://auth/callback?code=reload-code&state=${router.beginDeepLink()}`);

    expect(sent).toEqual([]);
    expect(router.markListenerReadyAndConsumePending()).toBe('reload-code');
  });
});
