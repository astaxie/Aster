import React from 'react';

import { i18nService } from '../services/i18n';
import type { getPersonalTierPresentation } from './accountMenuState';
import { ACCOUNT_MENU_COMPACT_CTA_CLASS_NAME } from './accountMenuStyles';

interface Props {
  tier: NonNullable<ReturnType<typeof getPersonalTierPresentation>>;
  onRecharge: () => Promise<void>;
}

export const PersonalAccountTier: React.FC<Props> = ({ tier, onRecharge }) => {
  const { firstRecharge, progress } = tier;
  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-secondary">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-foreground">{i18nService.t(tier.labelKey)}</span>
        <button
          type="button"
          className={`${ACCOUNT_MENU_COMPACT_CTA_CLASS_NAME} cursor-pointer bg-action text-action-foreground transition-colors hover:bg-action-hover`}
          onClick={() => void onRecharge()}
        >
          {i18nService.t(tier.actionKey)}
        </button>
      </div>
      {firstRecharge && (
        <p>{i18nService.t(firstRecharge.messageKey).replace('{minimum}', firstRecharge.minimum)}</p>
      )}
      {progress && (
        <div className="tabular-nums">
          <p>{i18nService.t('accountProThreshold').replace('{threshold}', progress.threshold)}</p>
          <p className="font-medium text-foreground">
            {i18nService.t('accountProProgress').replace('{paid}', progress.paid).replace('{remaining}', progress.remaining)}
          </p>
        </div>
      )}
      {tier.reached && <p>{i18nService.t('accountProThresholdReached')}</p>}
      <p>{i18nService.t('accountProBenefits')}</p>
      {tier.unavailable && <p>{i18nService.t('accountRechargeUnavailable')}</p>}
    </div>
  );
};
