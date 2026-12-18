# Avoid Gateway Restart on Model Switching — Design

## Overview

Eliminate OpenClaw gateway process restarts when users switch between 套餐模型 (aster-server) and 自定义模型 (custom providers), or between different custom providers with different apiKeys.

## Problem

When switching models across provider types, the gateway process is killed and restarted:

```
User switches model
  → store:set('app_config')
  → syncOpenClawConfig({ restartGatewayIfRunning: false })
  → collectSecretEnvVars() returns new ASTER_PROVIDER_API_KEY value
  → secretEnvVarsChanged = true
  → stopGateway() + startGateway()  ← user-visible disruption
```

Root cause: a single `ASTER_PROVIDER_API_KEY` env var holds the active provider's apiKey. Switching providers changes this value, and env vars are fixed at process spawn time — forcing a restart.

## Design

### Approach: Per-Provider Env Vars

Pre-register ALL configured provider apiKeys as separate env vars at gateway startup. Each provider in `openclaw.json` references its own placeholder. Switching models only changes which placeholder is used — env vars stay the same.

```
Before (single env var):
  ASTER_PROVIDER_API_KEY = <active provider's key>   ← changes on switch

After (per-provider env vars):
  ASTER_APIKEY_SERVER    = <accessToken>              ← always set
  ASTER_APIKEY_MOONSHOT  = <moonshot key>             ← always set
  ASTER_APIKEY_ANTHROPIC = <anthropic key>            ← always set
  ASTER_PROVIDER_API_KEY = <active key>               ← legacy fallback
```

### Architecture

```
resolveAllProviderApiKeys() ──────────────────────────┐
  (claudeSettings.ts)                                  │
  Enumerates all enabled providers + aster-server   │
  Returns: { SERVER: token, MOONSHOT: key, ... }        │
                                                        ▼
collectSecretEnvVars() ◄──── Sets ASTER_APIKEY_<NAME> for each provider
  (openclawConfigSync.ts)    All injected at gateway spawn time

buildProviderSelection() ──► apiKey: '${ASTER_APIKEY_<NAME>}'
  (openclawConfigSync.ts)    Each provider references its own placeholder
```

### Env Var Naming Convention

| Provider | Env Var Name | Source |
|----------|-------------|--------|
| aster-server | `ASTER_APIKEY_SERVER` | accessToken from auth |
| moonshot | `ASTER_APIKEY_MOONSHOT` | provider config apiKey |
| anthropic | `ASTER_APIKEY_ANTHROPIC` | provider config apiKey |
| ollama | `ASTER_APIKEY_OLLAMA` | `sk-aster-local` (no key needed) |
| custom | `ASTER_APIKEY_CUSTOM` | provider config apiKey |
| (legacy) | `ASTER_PROVIDER_API_KEY` | active provider's key (backward compat) |

Formula: `ASTER_APIKEY_` + `providerName.toUpperCase().replace(/[^A-Z0-9]/g, '_')`

For aster-server, hardcoded as `SERVER` (since it's a dynamic provider, not in app_config.providers).

### Changes

#### `src/main/libs/claudeSettings.ts`

New export `resolveAllProviderApiKeys()`:
- Reads auth tokens → sets `SERVER` key with accessToken
- Iterates `app_config.providers` → sets `<PROVIDER_NAME>` key for each enabled provider
- Skips providers without apiKey (except those that don't require one, like ollama)

#### `src/main/libs/openclawConfigSync.ts`

1. New helper `providerApiKeyEnvVar(providerName)` → `ASTER_APIKEY_<NAME>`
2. `buildProviderSelection()` — all 4 cases updated:
   - aster-server: `${ASTER_APIKEY_SERVER}` (was inline apiKey)
   - moonshot+codingPlan: `${ASTER_APIKEY_MOONSHOT}` (was `${ASTER_PROVIDER_API_KEY}`)
   - moonshot: `${ASTER_APIKEY_MOONSHOT}` (was `${ASTER_PROVIDER_API_KEY}`)
   - default: `${ASTER_APIKEY_<PROVIDER>}` (was `${ASTER_PROVIDER_API_KEY}`)
3. `collectSecretEnvVars()` — calls `resolveAllProviderApiKeys()` to set all env vars, keeps legacy `ASTER_PROVIDER_API_KEY` for backward compat

### When Gateway Still Restarts (Expected)

| Scenario | Restarts? | Why |
|----------|-----------|-----|
| Switch 套餐→自定义 | No | Both env vars pre-set |
| Switch between custom providers | No | Both env vars pre-set |
| User edits a provider's apiKey | Yes | Env var value changed |
| New provider enabled for first time | Yes | New env var added |
| accessToken refreshed | Yes | SERVER env var changed (infrequent) |

### Backward Compatibility

- `ASTER_PROVIDER_API_KEY` is still set (to active provider's key) as a legacy fallback
- Stale `openclaw.json` files referencing the old placeholder will still work
- After first sync, new placeholder format is written

## Testing

- Unit tests verify env var naming convention and switching stability
- Manual: switch between 套餐/自定义 models, verify no `stopGateway`/`startGateway` in logs
- Manual: send messages after switch to verify correct model/apiKey is used
