import fs from 'node:fs';
import path from 'node:path';

import { type AsterMailScope } from '../../shared/asterMail/constants';
import { getAsterMailScopes } from '../../shared/asterMail/scopes';
import { LegacyDesktop } from '../../shared/migration/legacyDesktop';

// Read the non-secret scope sidecar written by the OpenClaw mail integration.
export const LEGACY_MAIL_AUTHORIZATION_FILE = `${LegacyDesktop.Mail}-authorization.json`;
interface AuthorizationState { version: 1; clientId: string; id: string; scopes: AsterMailScope[] }

export function readAsterMailAuthorization(stateDir: string, clientId: string): AuthorizationState | undefined {
  try {
    const value = JSON.parse(fs.readFileSync(path.join(stateDir, LEGACY_MAIL_AUTHORIZATION_FILE), 'utf8')) as AuthorizationState;
    if (value.version !== 1 || value.clientId !== clientId || typeof value.id !== 'string' || !value.id
      || !Array.isArray(value.scopes) || value.scopes.some(scope => typeof scope !== 'string')) return undefined;
    return { ...value, scopes: getAsterMailScopes(value.scopes.join(' ')) };
  } catch { return undefined; }
}
