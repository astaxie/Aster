import { afterEach, expect, test, vi } from 'vitest';

import { FrozenLogOutcome, MainLogReporter, sendFrozenMainLogEvent } from '../src/main/libs/mainLogReporter';
import { getAnalyticsIdentitySnapshot } from '../src/renderer/services/analyticsIdentity';
import { getInstallationId } from '../src/renderer/services/installationId';
import { reportAnalyticsEvent } from '../src/renderer/services/logReporter';
import { LogReporterAction, LogReporterStoreKey } from '../src/shared/analytics/constants';

vi.mock('../src/renderer/services/analyticsIdentity', () => ({ getAnalyticsIdentitySnapshot: vi.fn() }));
vi.mock('../src/renderer/services/config', () => ({
  configService: { getConfig: () => ({ usageAnalyticsEnabled: true }) },
}));
vi.mock('../src/renderer/services/installationId', () => ({ getInstallationId: vi.fn() }));

afterEach(() => vi.unstubAllGlobals());

test('startup and sign-in skip analytics before capturing account or installation identifiers', async () => {
  const fetch = vi.fn();
  const store = {
    get: vi.fn().mockImplementation((key: string) => key === LogReporterStoreKey.AppConfig
      ? { usageAnalyticsEnabled: true }
      : { userId: 'aster-account' }),
    set: vi.fn(),
  };
  const reporter = new MainLogReporter({ appVersion: 'test', fetch, store });
  vi.stubGlobal('window', { aster: { api: { fetch } } });

  for (const action of [LogReporterAction.AppStarted, LogReporterAction.AuthLifecycle]) {
    await expect(reporter.report({ action })).resolves.toBe(false);
    await expect(reportAnalyticsEvent({ action })).resolves.toBe(false);
  }
  expect(reporter.captureContext()).toBeNull();
  expect(store.get).not.toHaveBeenCalled();
  expect(store.set).not.toHaveBeenCalled();
  expect(getAnalyticsIdentitySnapshot).not.toHaveBeenCalled();
  expect(getInstallationId).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});

test('a queued event targeting the legacy endpoint cannot be replayed', async () => {
  const fetch = vi.fn();
  const event = { url: 'https://retired.example.test/events?user_id=aster-account' };
  const options = { fetch, signal: new AbortController().signal };
  await expect(sendFrozenMainLogEvent(event, options)).resolves.toEqual({ outcome: FrozenLogOutcome.Rejected });
  expect(fetch).not.toHaveBeenCalled();
});
