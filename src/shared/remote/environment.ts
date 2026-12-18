import { ASTER_WEBSITE } from '../auth/accountService';

export const RemoteEnvironment = {
  Production: 'production',
  Test: 'test',
} as const;
export type RemoteEnvironment = typeof RemoteEnvironment[keyof typeof RemoteEnvironment];

const legacyEnvironments: Record<RemoteEnvironment, readonly string[]> = {
  [RemoteEnvironment.Production]: [ASTER_WEBSITE],
  [RemoteEnvironment.Test]: [
    'http://localhost:4381',
    'http://127.0.0.1:4381',
    'http://[::1]:4381',
  ],
};

function normalizeLegacyUrl(value: string): string {
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname.replace(/\/+$/u, '')}`;
  } catch { return value; }
}

export function remoteEnvironmentForOrigin(value: string): RemoteEnvironment | undefined {
  const normalized = normalizeLegacyUrl(value);
  return Object.values(RemoteEnvironment).find(mode => legacyEnvironments[mode].includes(normalized));
}

/** Compare historical local scopes without rewriting signed deletion evidence. */
export function sameRemoteEnvironment(left: string, right: string): boolean {
  return (remoteEnvironmentForOrigin(left) ?? left) === (remoteEnvironmentForOrigin(right) ?? right);
}

/** URL aliases are only used to migrate records written before client mode was stored. */
export function legacyRemoteEnvironments(environment: RemoteEnvironment, apiBaseUrl: string): string[] {
  const current = normalizeLegacyUrl(apiBaseUrl);
  const known = remoteEnvironmentForOrigin(current) ?? current;
  const belongsToOtherMode = Object.values(RemoteEnvironment).some(mode => mode !== environment && mode === known);
  return [...new Set([...legacyEnvironments[environment], ...(!belongsToOtherMode && current !== environment ? [current] : [])])];
}
