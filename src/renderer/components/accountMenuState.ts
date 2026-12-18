import { AccountTier, type AccountTierSummary, AuthSubscriptionStatus } from '@shared/auth/constants';
import type { SubscriptionTrialState } from '@shared/subscriptionTrial/constants';

import type {
  CreditItem,
  CreditsResetCampaignStatus,
  FreeCreditsReward,
  ProfileSummary,
} from '../store/slices/authSlice';

export interface AccountPlanPresentation {
  label: string;
  expiresAt: string | null;
  canUpgrade: boolean;
}

export const AccountPlanAnalyticsTier = {
  Advanced: 'advanced',
  Basic: 'basic',
  Enterprise: 'enterprise',
  Excellent: 'excellent',
  Professional: 'professional',
  Standard: 'standard',
  Unknown: 'unknown',
} as const;

export type AccountPlanAnalyticsTier =
  typeof AccountPlanAnalyticsTier[keyof typeof AccountPlanAnalyticsTier];

export interface AccountPlanAnalyticsContext {
  accountMode: 'personal' | 'enterprise' | 'unknown';
  subscriptionStatus: string;
  planTier: AccountPlanAnalyticsTier;
  hasSubscriptionPlan: boolean;
  canUpgrade: boolean;
}

const EXCELLENT_PLAN_LABEL_PATTERN = /(?:卓越|excellent|elite)/i;
const MAINLAND_CHINA_MOBILE_PATTERN = /^1[3-9]\d{9}$/;
const ENGLISH_PLAN_DISPLAY_LABELS: Partial<Record<AccountPlanAnalyticsTier, string>> = {
  [AccountPlanAnalyticsTier.Basic]: 'Free',
  [AccountPlanAnalyticsTier.Standard]: 'Standard',
  [AccountPlanAnalyticsTier.Advanced]: 'Advanced',
  [AccountPlanAnalyticsTier.Professional]: 'Professional',
  [AccountPlanAnalyticsTier.Excellent]: 'Elite',
};
const PLAN_TIER_PATTERNS: Array<{
  pattern: RegExp;
  tier: AccountPlanAnalyticsTier;
}> = [
  { pattern: /(?:卓越|excellent|elite)/i, tier: AccountPlanAnalyticsTier.Excellent },
  { pattern: /(?:专业|professional|\bpro\b)/i, tier: AccountPlanAnalyticsTier.Professional },
  { pattern: /(?:进阶|advanced)/i, tier: AccountPlanAnalyticsTier.Advanced },
  { pattern: /(?:标准|standard)/i, tier: AccountPlanAnalyticsTier.Standard },
  { pattern: /(?:基础|免费|basic|free)/i, tier: AccountPlanAnalyticsTier.Basic },
];

const getPlanTierFromLabel = (labelSource: string): AccountPlanAnalyticsTier | null => (
  PLAN_TIER_PATTERNS.find(({ pattern }) => pattern.test(labelSource))?.tier ?? null
);

const formatPlanLabel = (
  label: string,
  isEnglish: boolean,
  labelSource = label,
): string => {
  const trimmedLabel = label.trim();
  if (!trimmedLabel) {
    return trimmedLabel;
  }
  if (isEnglish) {
    const tier = getPlanTierFromLabel(labelSource);
    return tier ? ENGLISH_PLAN_DISPLAY_LABELS[tier] ?? trimmedLabel : trimmedLabel;
  }
  if (trimmedLabel.endsWith('套餐')) return trimmedLabel;
  return `${trimmedLabel}套餐`;
};

const normalizePotentialPhoneNumber = (value: string): string => (
  value.trim().replace(/[\s-]/g, '').replace(/^\+?86/, '')
);

export function maskPhoneLikeAccountName(value?: string | null): string {
  const trimmedValue = value?.trim();
  if (!trimmedValue) return '';

  const normalizedPhone = normalizePotentialPhoneNumber(trimmedValue);
  if (MAINLAND_CHINA_MOBILE_PATTERN.test(normalizedPhone)) {
    return `${normalizedPhone.slice(0, 3)}****${normalizedPhone.slice(-4)}`;
  }

  return trimmedValue;
}

export function getAccountMenuDisplayName(input: {
  fallback: string;
  profileNickname?: string | null;
  userNickname?: string | null;
  userPhone?: string | null;
}): string {
  const profileName = maskPhoneLikeAccountName(input.profileNickname);
  if (profileName) return profileName;

  const userName = maskPhoneLikeAccountName(input.userNickname);
  if (userName) return userName;

  const normalizedPhone = normalizePotentialPhoneNumber(input.userPhone ?? '');
  if (MAINLAND_CHINA_MOBILE_PATTERN.test(normalizedPhone)) {
    return `${normalizedPhone.slice(0, 3)}****${normalizedPhone.slice(-4)}`;
  }
  if (normalizedPhone) {
    return `****${normalizedPhone.slice(-4)}`;
  }

  return input.fallback;
}

export function getAccountPlanPresentation(
  creditItems: CreditItem[],
  isEnglish: boolean,
): AccountPlanPresentation | null {
  const subscription = creditItems.find(item => item.type === 'subscription');
  if (!subscription) return null;

  return {
    label: formatPlanLabel(
      isEnglish ? subscription.labelEn || subscription.label : subscription.label,
      isEnglish,
      `${subscription.label} ${subscription.labelEn}`,
    ),
    expiresAt: subscription.expiresAt,
    canUpgrade: !EXCELLENT_PLAN_LABEL_PATTERN.test(`${subscription.label} ${subscription.labelEn}`),
  };
}

export function personalPlanLabelKey(summary: ProfileSummary | null) {
  return summary?.creditCheckoutEnabled !== undefined
    && summary.creditItems.some(item => item.type === 'boost' && item.creditsRemaining > 0)
    ? 'planPrepaid'
    : 'planFree';
}

const yuan = (fen: number) => (fen / 100).toFixed(fen % 100 === 0 ? 0 : 2);

// A tier can be assigned by an administrator. Only the server determines it,
// even when the account has spent all its credits or reached the threshold.
export function getPersonalTierPresentation(summary: AccountTierSummary | null) {
  if (summary?.tier !== AccountTier.Basic && summary?.tier !== AccountTier.Pro) return null;
  const pro = summary.tier === AccountTier.Pro;
  const { proUpgrade, creditCheckoutEnabled } = summary;
  const reached = !pro && proUpgrade?.remainingFen === 0;
  let actionKey = 'accountRechargeDetails';
  if (creditCheckoutEnabled && !reached) {
    actionKey = proUpgrade?.firstRecharge === false
      ? 'accountCustomRecharge'
      : pro || !proUpgrade ? 'authGoRecharge' : 'accountUpgradePro';
  }
  return {
    labelKey: pro ? 'accountTierPro' : 'accountTierBasic',
    actionKey,
    unavailable: creditCheckoutEnabled === false && !reached,
    reached,
    firstRecharge: proUpgrade?.firstRecharge ? {
      messageKey: pro ? 'accountFirstRecharge' : 'accountFirstRechargePro',
      minimum: yuan(proUpgrade.thresholdFen),
    } : null,
    progress: proUpgrade && !pro && !reached && !proUpgrade.firstRecharge ? {
      paid: yuan(proUpgrade.paidFen),
      remaining: yuan(proUpgrade.remainingFen),
      threshold: yuan(proUpgrade.thresholdFen),
    } : null,
  } as const;
}

export function getAccountPlanAnalyticsContext(input: {
  accountMode?: 'personal' | 'enterprise' | null;
  creditItems: CreditItem[];
  planName?: string | null;
  subscriptionStatus?: string | null;
}): AccountPlanAnalyticsContext {
  const subscription = input.creditItems.find(item => item.type === 'subscription');
  const accountMode = input.accountMode ?? 'unknown';
  const subscriptionStatus = input.subscriptionStatus?.trim() || (
    accountMode === 'enterprise'
      ? AuthSubscriptionStatus.Enterprise
      : subscription
        ? AuthSubscriptionStatus.Active
        : AuthSubscriptionStatus.Free
  );
  const canUpgrade = subscription
    ? !EXCELLENT_PLAN_LABEL_PATTERN.test(`${subscription.label} ${subscription.labelEn}`)
    : accountMode !== 'enterprise';

  if (accountMode === 'enterprise' || subscriptionStatus === AuthSubscriptionStatus.Enterprise) {
    return {
      accountMode,
      subscriptionStatus,
      planTier: AccountPlanAnalyticsTier.Enterprise,
      hasSubscriptionPlan: Boolean(subscription),
      canUpgrade,
    };
  }

  if (!subscription && subscriptionStatus === AuthSubscriptionStatus.Free) {
    return {
      accountMode,
      subscriptionStatus,
      planTier: AccountPlanAnalyticsTier.Basic,
      hasSubscriptionPlan: false,
      canUpgrade,
    };
  }

  const labelSource = [
    input.planName,
    subscription?.label,
    subscription?.labelEn,
  ].filter(Boolean).join(' ');
  const matchedTier = PLAN_TIER_PATTERNS.find(({ pattern }) => pattern.test(labelSource));

  return {
    accountMode,
    subscriptionStatus,
    planTier: matchedTier?.tier ?? AccountPlanAnalyticsTier.Unknown,
    hasSubscriptionPlan: Boolean(subscription),
    canUpgrade,
  };
}

export function getFinalRewards(
  status?: CreditsResetCampaignStatus,
): FreeCreditsReward[] {
  const rewards = status?.freeCreditsRewards?.length
    ? status.freeCreditsRewards
    : status?.freeCreditsReward
      ? [status.freeCreditsReward]
      : [];
  return [...rewards].sort((a, b) => a.claimDeadline.localeCompare(b.claimDeadline));
}

// Ops can hide the entry through the server flag; older servers omit it, so a
// missing value stays hidden. Logged-out users see it to be drawn into login.
export function isPennyActivityMenuEntryVisible(
  state: Pick<SubscriptionTrialState, 'clientMenuEntryVisible' | 'eligible'> | null,
  input: { isLoggedIn: boolean; isEnterprise: boolean },
): boolean {
  if (input.isEnterprise || state?.clientMenuEntryVisible !== true) return false;
  return !input.isLoggedIn || state.eligible === true;
}
