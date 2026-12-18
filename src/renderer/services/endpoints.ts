/**
 * 集中管理所有业务 API 端点。
 * 后续新增的业务接口也应在此文件中配置。
 */

import { ASTER_ACCOUNT_SERVICE, ASTER_WEBSITE } from '../../shared/auth/accountService';
import { isValidLlmTraceId } from '../../shared/cowork/llmTurnUsage';
import { configService } from './config';

export const isTestModeEnabled = () => {
  return configService.getConfig().app?.testMode === true;
};

export const MobileAppEntryKind = {
  OfficialSite: 'official_site',
  AppDownload: 'app_download',
} as const;

export interface MobileAppEntry {
  kind: typeof MobileAppEntryKind[keyof typeof MobileAppEntryKind];
  url: string;
}

export const resolveMobileAppEntry = (landingUrl = ''): Readonly<MobileAppEntry> => {
  const candidate = landingUrl.trim();
  if (candidate) {
    try {
      const url = new URL(candidate);
      if (url.protocol === 'https:' && !url.username && !url.password) {
        return Object.freeze({ kind: MobileAppEntryKind.AppDownload, url: candidate });
      }
    } catch {
      // Malformed URLs fall back to the official site below.
    }
  }
  const origin = ASTER_ACCOUNT_SERVICE?.portalOrigin ?? ASTER_WEBSITE;
  return Object.freeze({ kind: MobileAppEntryKind.OfficialSite, url: `${origin}/` });
};

export const MobilePlatform = { IOS: 'iOS', Android: 'Android' } as const;
export type MobilePlatform = typeof MobilePlatform[keyof typeof MobilePlatform];

// A store or beta link may go live on one platform before the other.
export function getMobileAppEntry(platform?: MobilePlatform): Readonly<MobileAppEntry> {
  const landing = import.meta.env.VITE_ASTER_MOBILE_DOWNLOAD_URL;
  if (platform === MobilePlatform.IOS) return resolveMobileAppEntry(import.meta.env.VITE_ASTER_IOS_DOWNLOAD_URL || landing);
  if (platform === MobilePlatform.Android) return resolveMobileAppEntry(import.meta.env.VITE_ASTER_ANDROID_DOWNLOAD_URL || landing);
  return resolveMobileAppEntry(landing);
}

// Portal 页面
const getPortalBase = () => (ASTER_ACCOUNT_SERVICE?.portalOrigin ?? ASTER_WEBSITE) + '/portal#';

export const PortalPricingKeyfrom = {
  HtmlShare: 'html_share',
  SiteDeployment: 'site_deployment',
} as const;

export type PortalPricingKeyfrom =
  (typeof PortalPricingKeyfrom)[keyof typeof PortalPricingKeyfrom];

export interface PortalPricingUrlOptions {
  traceId?: string;
  offerToken?: string;
  tab?: 'subscription' | 'boost';
}

export const getPortalPricingUrl = (
  keyfrom?: PortalPricingKeyfrom,
  options: PortalPricingUrlOptions = {},
) => {
  const query = new URLSearchParams();
  if (keyfrom) query.set('keyfrom', keyfrom);
  if (options.traceId) query.set('trace_id', options.traceId);
  if (options.offerToken) query.set('offerToken', options.offerToken);
  if (options.tab) query.set('tab', options.tab);
  const queryString = query.toString();
  const suffix = queryString ? `?${queryString}` : '';
  return `${getPortalBase()}/pricing${suffix}`;
};
const PENNY_BANNER_TARGET = 'penny';
export const getPortalSubscriptionTrialUrl = (campaignCode?: string, options: { checkout?: boolean } = {}) => {
  const query = new URLSearchParams({ tab: 'subscription', banner: PENNY_BANNER_TARGET });
  if (campaignCode) query.set('trialCampaign', campaignCode);
  if (options.checkout) query.set('trialCheckout', '1');
  return `${getPortalBase()}/pricing?${query}`;
};

// Sidebar banners have no campaign type field. Preserve configured destinations and
// attribution, adding the slide target only to Portal links for the penny offer.
export const getClientBannerTargetUrl = (linkUrl: string, description: string): string => {
  const describesTrial = /(?:^|[^\d])0\.01(?:[^\d]|$)/.test(description);
  if (!linkUrl) return describesTrial ? getPortalSubscriptionTrialUrl() : getPortalInvitationUrl();
  try {
    const url = new URL(linkUrl);
    if (url.origin !== (ASTER_ACCOUNT_SERVICE?.portalOrigin ?? ASTER_WEBSITE)) return linkUrl;
    const hashRoute = url.hash.startsWith('#/');
    const route = new URL(hashRoute ? url.hash.slice(1) : url.pathname + url.search, url.origin);
    const isPricing = hashRoute
      ? ['/', '/pricing'].includes(route.pathname)
      : ['/', '/pricing', '/portal', '/portal/'].includes(route.pathname);
    if (!isPricing || !(describesTrial || route.searchParams.has('trialCampaign') || route.searchParams.get('banner') === PENNY_BANNER_TARGET)) return linkUrl;
    route.searchParams.set('banner', PENNY_BANNER_TARGET);
    route.searchParams.set('tab', 'subscription');
    if (hashRoute) url.hash = route.pathname + route.search;
    else url.search = route.search;
    return url.toString();
  } catch {
    return linkUrl;
  }
};

export const getPortalProfileUrl = () => `${getPortalBase()}/${ASTER_ACCOUNT_SERVICE ? 'profile?tab=used' : 'profile'}`;
export const getPortalTurnUsageUrl = (traceId: string) => {
  if (ASTER_ACCOUNT_SERVICE) return getPortalProfileUrl();
  const query = new URLSearchParams({ tab: 'used' });
  if (isValidLlmTraceId(traceId)) query.set('usageTrace', traceId);
  return `${getPortalBase()}/profile?${query}`;
};
export const getPortalCreditsDetailUrl = () => `${getPortalBase()}/profile/detail`;
export const getPortalRechargeUrl = () => `${getPortalBase()}/${ASTER_ACCOUNT_SERVICE ? 'recharge' : ''}`;
export const getPortalModelsUrl = () => `${getPortalBase()}/models`;
export const getPortalInvitationUrl = () => `${getPortalBase()}/invitation`;
export const getPortalPennyActivityUrl = () => {
  const url = new URL(getPortalBase());
  url.searchParams.set('keyfrom', 'client_menu');
  url.hash = `/${url.search}&banner=${PENNY_BANNER_TARGET}&tab=subscription`;
  return url.href;
};
export const getPortalCreditsResetActivityUrl = (campaignCode?: string) => (
  `${getPortalBase()}/profile?activity=credits_reset${campaignCode ? `&campaignCode=${encodeURIComponent(campaignCode)}` : ''}`
);

export const getEnterpriseMemberProfileUrl = (enterpriseId: number) => (
  `${getPortalBase()}/enterprise/profile/${encodeURIComponent(String(enterpriseId))}`
);

const getEnterpriseConsoleBaseUrl = (enterpriseId: number) => (
  `${getPortalBase()}/enterprise/console/${encodeURIComponent(String(enterpriseId))}`
);

export const getEnterpriseOverviewUrl = (enterpriseId: number) => (
  `${getEnterpriseConsoleBaseUrl(enterpriseId)}/overview`
);

export const getEnterpriseUsageUrl = (enterpriseId: number) => (
  `${getEnterpriseConsoleBaseUrl(enterpriseId)}/usage`
);

export const getEnterpriseBillingUrl = (enterpriseId: number) => (
  `${getEnterpriseConsoleBaseUrl(enterpriseId)}/billing`
);

export const getEnterpriseRechargeUrl = (enterpriseId: number) => (
  `${getEnterpriseConsoleBaseUrl(enterpriseId)}/recharge`
);
