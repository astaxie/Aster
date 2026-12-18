import { AsterMail, AsterMailAuth } from '../../shared/asterMail/constants';
import type { McpOAuthTokenRecord } from './mcpOAuthManager';

export interface AsterMailOAuthConfig {
  clientId: string;
  mcpUrl: string;
  authorizeUrl: string;
  tokenUrl: string;
  redirectUri: string;
}

/** A single OAuth client can be registered for more than one protected resource. */
export function matchesAsterMailRegistration(
  token: McpOAuthTokenRecord | null | undefined,
  config: AsterMailOAuthConfig,
): token is McpOAuthTokenRecord & { mailAuthorizationId: string } {
  return Boolean(token?.mailAuthorizationId && token.clientId === config.clientId && token.resource === config.mcpUrl);
}

/** Desktop builds share the registered defaults; local development may override them. */
export function getAsterMailOAuthConfig(isPackaged: boolean, env = process.env): AsterMailOAuthConfig | undefined {
  const clientId = (!isPackaged && env.ASTER_MAIL_CLIENT_ID?.trim()) || AsterMail.ClientId;
  if (!clientId) return undefined;
  const mcpUrl = (!isPackaged && env.ASTER_MAIL_MCP_URL?.trim()) || AsterMail.Endpoint;
  try {
    const url = new URL(mcpUrl);
    if (url.protocol !== 'https:' || url.username || url.password) return undefined;
  } catch { return undefined; }
  return {
    clientId,
    mcpUrl,
    authorizeUrl: AsterMailAuth.AuthorizeUrl,
    tokenUrl: AsterMailAuth.TokenUrl,
    redirectUri: AsterMailAuth.RedirectUri,
  };
}
