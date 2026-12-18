import { AccountTier } from '@shared/auth/constants';
import { EnterpriseAccountMode } from '@shared/enterpriseAccount/constants';
import type { RemoteSettingsState } from '@shared/remote/constants';
import React, { useState } from 'react';
import { useSelector } from 'react-redux';

import { authService } from '../../services/auth';
import { getPortalRechargeUrl } from '../../services/endpoints';
import { i18nService } from '../../services/i18n';
import { remoteSettingsService } from '../../services/remoteSettings';
import type { RootState } from '../../store';
import { getPersonalTierPresentation } from '../accountMenuState';
import { SETTINGS_PRIMARY_BUTTON_CLASS } from '../settings/SettingsLayout';

const t = (key: string) => i18nService.t(key);

interface Props {
  state: RemoteSettingsState;
  openLink: (url: string) => Promise<void>;
}

export function RemoteProUpgradeGuide({ state, openLink }: Props): React.ReactElement {
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState('');
  const summary = useSelector((root: RootState) => root.auth.profileSummary);
  const personal = state.owner?.scopeKey === EnterpriseAccountMode.Personal;
  const profile = personal && summary && String(summary.id) === state.owner?.userId ? summary : null;
  const tier = profile?.tier === AccountTier.Basic ? getPersonalTierPresentation(profile) : null;
  const canUpgrade = tier && !tier.reached && profile?.creditCheckoutEnabled === true;

  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setFeedback('');
    try {
      const result = await authService.checkQuota();
      await remoteSettingsService.refresh();
      const snapshot = remoteSettingsService.getSnapshot();
      setFeedback(result.success && !snapshot.error ? 'remoteProStillPending' : 'remoteProRefreshFailed');
    } catch {
      setFeedback('remoteProRefreshFailed');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="mt-1 space-y-1 tabular-nums">
      {!personal && <p>{t('remoteProContactAdmin')}</p>}
      {personal && !tier && <p>{t(profile?.tier === AccountTier.Pro ? 'remoteProSyncPending' : 'remoteProCheckHint')}</p>}
      {tier?.reached && <p>{t('accountProThresholdReached')}</p>}
      {tier?.firstRecharge && !tier.reached && (
        <p>{t('remoteProFirstRecharge').replace('{minimum}', tier.firstRecharge.minimum)}</p>
      )}
      {tier?.progress && (
        <>
          <p>{t('accountProThreshold').replace('{threshold}', tier.progress.threshold)}</p>
          <p className="font-medium text-foreground">
            {t('accountProProgress').replace('{paid}', tier.progress.paid).replace('{remaining}', tier.progress.remaining)}
          </p>
        </>
      )}
      {tier?.unavailable && <p>{t('accountRechargeUnavailable')}</p>}
      {canUpgrade && <p>{t('remoteProReturnHint')}</p>}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-2">
        {canUpgrade && (
          <button type="button" className={SETTINGS_PRIMARY_BUTTON_CLASS} disabled={refreshing}
            onClick={() => { void openLink(getPortalRechargeUrl()); }}>
            {t('remoteProUpgradeAction')}
          </button>
        )}
        <button type="button" disabled={refreshing} onClick={() => { void refresh(); }}
          className="h-8 text-xs font-medium text-foreground underline-offset-2 hover:underline disabled:opacity-50">
          {t(refreshing ? 'remoteProCheckingAction' : 'remoteProRefreshAction')}
        </button>
      </div>
      {feedback && <p role="status">{t(feedback)}</p>}
    </div>
  );
}
