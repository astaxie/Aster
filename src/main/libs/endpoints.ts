import { app } from '@desktop';

import { ASTER_ACCOUNT_SERVICE, ASTER_WEBSITE } from '../../shared/auth/accountService';
import { HtmlSharePublicRoute } from '../../shared/htmlShare/constants';
import type { SqliteStore } from '../sqliteStore';
import { resolveDevelopmentServerBaseUrl } from './developmentServerBaseUrl';

let cachedTestMode: boolean | null = null;
let loggedDevelopmentServerBaseUrl: string | null = null;

/**
 * Read testMode from store and cache it.
 * Call once at startup and again whenever app_config changes.
 */
export function refreshEndpointsTestMode(store: SqliteStore): void {
  const appConfig = store.get<any>('app_config');
  cachedTestMode = appConfig?.app?.testMode === true;
}

/**
 * Whether the app is in test mode.
 * Uses cached value after init; falls back to !app.isPackaged before init.
 */
export const isTestModeEnabled = (): boolean => {
  return cachedTestMode ?? !app.isPackaged;
};

/**
 * Account API origin, with a local override for unconfigured development builds.
 * Used for auth exchange/refresh, models, proxy, etc.
 */
export const getServerApiBaseUrl = (): string => {
  // A configured account must always exchange and refresh on its own API.
  if (ASTER_ACCOUNT_SERVICE) return ASTER_ACCOUNT_SERVICE.apiOrigin;
  const defaultBaseUrl = ASTER_WEBSITE;
  const serverBaseUrl = resolveDevelopmentServerBaseUrl({
    defaultBaseUrl,
    developmentOverride: process.env.ASTER_SERVER_BASE_URL,
    isDev: process.env.NODE_ENV === 'development',
    isPackaged: app.isPackaged,
  });
  if (serverBaseUrl !== defaultBaseUrl
      && loggedDevelopmentServerBaseUrl !== serverBaseUrl) {
    console.warn(
      `[Endpoints] routing all server traffic to development origin ${serverBaseUrl}`,
    );
    loggedDevelopmentServerBaseUrl = serverBaseUrl;
  }
  return serverBaseUrl;
};

export const getHtmlSharePublicBaseUrl = (): string => {
  return `${getServerApiBaseUrl()}${HtmlSharePublicRoute.Root}`;
};

// Update feeds are optional. Skip unconfigured checks before building a request.
export const getUpdateCheckUrl = (): string => process.env.ASTER_UPDATE_URL?.trim() ?? '';
export const getManualUpdateCheckUrl = (): string => process.env.ASTER_MANUAL_UPDATE_URL?.trim() || getUpdateCheckUrl();
export const getFallbackDownloadUrl = (): string => ASTER_WEBSITE;

const getPortalBase = (): string => (ASTER_ACCOUNT_SERVICE?.portalOrigin ?? ASTER_WEBSITE) + '/portal#';

export const getPortalTasksUrl = (): string => `${getPortalBase()}/profile/detail?tab=tasks`;

export const getImageCreationExamplesUrl = (): string => process.env.ASTER_IMAGE_EXAMPLES_URL?.trim() ?? '';
export const getPptCreationExamplesUrl = (): string => process.env.ASTER_PPT_EXAMPLES_URL?.trim() ?? '';
