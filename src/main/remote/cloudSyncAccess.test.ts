import { describe, expect, test, vi } from 'vitest';

import { AccountTier } from '../../shared/auth/constants';
import { CloudSyncAccess } from './cloudSyncAccess';

const quotaUrl = 'https://account.test/api/user/quota';
const syncUrl = 'https://account.test/api/remote/v1/capabilities';
const quota = (tier: AccountTier) => Response.json({ code: 0, data: { tier } });

describe('cloud sync access', () => {
  test('requires explicit Pro status across login and refresh', async () => {
    const changed = vi.fn();
    const access = new CloudSyncAccess(changed);
    expect(access.entitled).toBe(false);
    access.acceptLogin({}, { cloudSyncEntitled: true });
    access.acceptLogin({ tier: AccountTier.Basic }, { hasPaidCredits: true });
    expect(access.entitled).toBe(false);
    access.acceptLogin({ tier: AccountTier.Pro }, { cloudSyncEntitled: true });
    expect(access.entitled).toBe(true);
    const response = await access.observe(quotaUrl, async () => quota(AccountTier.Basic));
    expect(await response.json()).toEqual({ code: 0, data: { tier: AccountTier.Basic } });
    expect(access.entitled).toBe(false);
    await access.observe(quotaUrl, async () => quota(AccountTier.Pro));
    expect(access.entitled).toBe(true);
    expect(changed).toHaveBeenCalledTimes(3);
  });

  test('invalidates pending responses on a switch and on a Pro-only rejection', async () => {
    const access = new CloudSyncAccess(vi.fn());
    const oldSession = access.observe(quotaUrl, async () => quota(AccountTier.Pro));
    access.reset();
    await oldSession;
    expect(access.entitled).toBe(false);
    access.acceptLogin({ tier: AccountTier.Pro }, {});
    await access.observe(syncUrl, async () => Response.json({}, { status: 403 }));
    expect(access.entitled).toBe(true);
    let finish!: (response: Response) => void;
    const stale = access.observe(quotaUrl, () => new Promise(resolve => { finish = resolve; }));
    await access.observe(syncUrl, async () => Response.json({ data: { reason: 'CLOUD_SYNC_PRO_REQUIRED' } }, { status: 403 }));
    finish(quota(AccountTier.Pro));
    await stale;
    expect(access.entitled).toBe(false);
  });
});
