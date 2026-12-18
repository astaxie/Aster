import { afterEach, describe, expect, test, vi } from 'vitest';

import type { SqliteStore } from '../sqliteStore';

const desktopState = vi.hoisted(() => ({ isPackaged: false }));

vi.mock('@desktop', () => ({
  app: {
    get isPackaged() {
      return desktopState.isPackaged;
    },
  },
}));

import {
  isTestModeEnabled,
  refreshEndpointsTestMode,
} from './endpoints';

const createMockStore = (testMode?: boolean): SqliteStore => ({
  get: () => (testMode === undefined ? undefined : { app: { testMode } }),
}) as unknown as SqliteStore;

describe('endpoint test mode', () => {
  afterEach(() => {
    desktopState.isPackaged = false;
    refreshEndpointsTestMode(createMockStore(false));
  });

  test('uses production mode in dev builds when testMode is false or unset', () => {
    desktopState.isPackaged = false;

    refreshEndpointsTestMode(createMockStore(undefined));
    expect(isTestModeEnabled()).toBe(false);

    refreshEndpointsTestMode(createMockStore(false));
    expect(isTestModeEnabled()).toBe(false);
  });

  test('can switch test mode in packaged builds', () => {
    desktopState.isPackaged = true;

    refreshEndpointsTestMode(createMockStore(true));
    expect(isTestModeEnabled()).toBe(true);

    refreshEndpointsTestMode(createMockStore(false));
    expect(isTestModeEnabled()).toBe(false);
  });
});
