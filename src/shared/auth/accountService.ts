import settings from './accountService.json';

export interface AccountService {
  apiOrigin: string;
  portalOrigin: string;
  loginUrl: string;
  termsUrl: string;
}

// Both desktop processes use the same build configuration. Only a complete
// deployment may initiate sign-in or receive an authorization code.
export function resolveAccountService(config: typeof settings): Readonly<AccountService> | null {
  if (!config.apiOrigin || !config.loginUrl || !config.termsUrl) return null;
  try {
    const api = new URL(config.apiOrigin);
    const login = new URL(config.loginUrl);
    const terms = new URL(config.termsUrl);
    if (api.href !== `${api.origin}/`) return null;
    for (const url of [api, login, terms]) {
      if (url.protocol !== 'https:' || url.username || url.password) return null;
    }
    return Object.freeze({
      apiOrigin: api.origin,
      portalOrigin: login.origin,
      loginUrl: login.href,
      termsUrl: terms.href,
    });
  } catch {
    return null;
  }
}

export const ASTER_WEBSITE = 'https://aster.thinkinai.xyz';
export const ASTER_ACCOUNT_SERVICE = resolveAccountService(settings);

/** Destination used by quota error actions in both desktop processes. */
export const getAccountRechargeUrl = (): string => (
  ASTER_ACCOUNT_SERVICE
    ? `${ASTER_ACCOUNT_SERVICE.portalOrigin}/portal#/recharge`
    : `${ASTER_WEBSITE}/portal#/pricing`
);
