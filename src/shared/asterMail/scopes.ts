import { AsterMailDefaultScopes, AsterMailReadTools, AsterMailScope, AsterMailTool } from './constants';

/** Profiles created before scope persistence were strictly read-only. */
export function getAsterMailScopes(scope?: string): AsterMailScope[] {
  if (scope === undefined) return [AsterMailScope.Read];
  const known = new Set<string>(Object.values(AsterMailScope));
  return [...new Set(scope.trim().split(/\s+/))].filter((value): value is AsterMailScope => known.has(value));
}

export function getAsterMailRequestedScopes(allowDelete = false): AsterMailScope[] {
  return [...AsterMailDefaultScopes, ...(allowDelete ? [AsterMailScope.Delete] : [])];
}

/** Protected writes are supplied by the desktop confirmation adapter, never raw MCP tools. */
export function getAsterMailNativeTools(scopes: readonly string[]): AsterMailTool[] {
  return [
    ...(scopes.includes(AsterMailScope.Read) ? AsterMailReadTools : []),
    ...(scopes.includes(AsterMailScope.Profile) ? [AsterMailTool.GetProfile] : []),
    ...(scopes.includes(AsterMailScope.Compose) ? [
      AsterMailTool.CreateDraft, AsterMailTool.UpdateDraft,
      AsterMailTool.UpdateMessageReadState, AsterMailTool.UpdateMessageFlagState,
    ] : []),
  ];
}
