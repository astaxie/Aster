import { randomUUID } from 'node:crypto';

import { AsterMailAuth, AsterMailFailure, type AsterMailScope } from '../../shared/asterMail/constants';
import { getAsterMailScopes } from '../../shared/asterMail/scopes';
import { type AsterMailOAuthConfig,matchesAsterMailRegistration } from './asterMailConfig';
import { type AsterMailCredential, AsterMailOAuthError } from './asterMailOAuth';
import type { McpOAuthManager, McpOAuthTokenRecord } from './mcpOAuthManager';
import type { McpServerRecord } from './mcpStore';

export interface AsterMailAuthStore {
  status(): Promise<{ connected: boolean; expiresAt?: number; scopes?: AsterMailScope[] }>;
  save(credential: AsterMailCredential): Promise<void>;
  remove(): Promise<void>;
}

export function mailTokenRecord(serverId: string, credential: AsterMailCredential, resource: string): McpOAuthTokenRecord {
  return {
    serverId, resource, accessToken: credential.access, refreshToken: credential.refresh,
    expiresAtMs: credential.expires, tokenType: 'Bearer', clientId: credential.clientId,
    scope: getAsterMailScopes(credential.scope).join(' '), tokenEndpoint: AsterMailAuth.TokenUrl,
    mailAuthorizationId: credential.authorizationId ?? randomUUID(), updatedAt: Date.now(),
  };
}

export function createAsterMailAuthStore(manager: McpOAuthManager, config: AsterMailOAuthConfig,
  getServer: () => McpServerRecord | undefined, invalidate: () => void): AsterMailAuthStore {
  return {
    async status() {
      const server = getServer();
      let token = server?.enabled ? manager.getToken(server.id) : null;
      if (!server || !matchesAsterMailRegistration(token, config)) return { connected: false };
      if (token.expiresAtMs !== undefined && token.expiresAtMs <= Date.now()) {
        const status = await manager.checkAuthorizationStatus(server.id);
        const current = manager.getToken(server.id);
        if (!status.authorized || !matchesAsterMailRegistration(current, config) || current.mailAuthorizationId !== token.mailAuthorizationId) return { connected: false };
        token = current;
      }
      return { connected: true, expiresAt: token.expiresAtMs, scopes: getAsterMailScopes(token.scope) };
    },
    async save(credential) {
      const server = getServer();
      if (!server || credential.clientId !== config.clientId) throw new AsterMailOAuthError(AsterMailFailure.StorageFailed);
      invalidate();
      manager.saveToken(mailTokenRecord(server.id, credential, config.mcpUrl));
    },
    async remove() {
      invalidate();
      const server = getServer();
      if (server) manager.deleteToken(server.id);
    },
  };
}
