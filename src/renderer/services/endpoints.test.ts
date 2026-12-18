import * as accountService from '@shared/auth/accountService';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { configService } from './config';
import {
  getClientBannerTargetUrl,
  getEnterpriseBillingUrl,
  getEnterpriseMemberProfileUrl,
  getEnterpriseOverviewUrl,
  getEnterpriseRechargeUrl,
  getEnterpriseUsageUrl,
  getMobileAppEntry,
  getPortalCreditsDetailUrl,
  getPortalCreditsResetActivityUrl,
  getPortalInvitationUrl,
  getPortalModelsUrl,
  getPortalPricingUrl,
  getPortalProfileUrl,
  getPortalRechargeUrl,
  getPortalSubscriptionTrialUrl,
  getPortalTurnUsageUrl,
  MobileAppEntryKind,
  PortalPricingKeyfrom,
  resolveMobileAppEntry,
} from './endpoints';

const mockTestMode = (testMode: boolean) => {
  vi.spyOn(configService, 'getConfig').mockReturnValue({
    app: { testMode },
  } as ReturnType<typeof configService.getConfig>);
};

beforeEach(() => {
  vi.stubEnv('VITE_ASTER_MOBILE_DOWNLOAD_URL', '');
  vi.spyOn(accountService, 'ASTER_ACCOUNT_SERVICE', 'get').mockReturnValue(null);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test.each([false, true])('the configured account portal takes precedence over test mode %s', testMode => {
  mockTestMode(testMode);
  const portalOrigin = 'https://accounts.example.com';
  vi.spyOn(accountService, 'ASTER_ACCOUNT_SERVICE', 'get').mockReturnValue({
    apiOrigin: 'https://api.example.com',
    portalOrigin,
    loginUrl: `${portalOrigin}/login`,
    termsUrl: `${portalOrigin}/terms`,
  });

  expect(getPortalProfileUrl()).toBe(`${portalOrigin}/portal#/profile?tab=used`);
  expect(getMobileAppEntry()).toEqual({ kind: MobileAppEntryKind.OfficialSite, url: `${portalOrigin}/` });
  expect(getPortalTurnUsageUrl('0123456789abcdef0123456789abcdef')).toBe(getPortalProfileUrl());
  expect(getPortalTurnUsageUrl('not-a-trace')).toBe(`${portalOrigin}/portal#/profile?tab=used`);
  expect(getPortalRechargeUrl()).toBe(`${portalOrigin}/portal#/recharge`);
  expect(getPortalModelsUrl()).toBe(`${portalOrigin}/portal#/models`);
  expect(getPortalPricingUrl()).toBe(`${portalOrigin}/portal#/pricing`);
  expect(getEnterpriseBillingUrl(1001)).toBe(`${portalOrigin}/portal#/enterprise/console/1001/billing`);
  expect(getClientBannerTargetUrl(getPortalPricingUrl(), '0.01')).toBe(
    `${portalOrigin}/portal#/pricing?banner=penny&tab=subscription`,
  );
});

test('portal account urls use production base when test mode is disabled', () => {
  mockTestMode(false);

  expect(getPortalProfileUrl()).toBe('https://aster.thinkinai.xyz/portal#/profile');
  expect(getPortalCreditsDetailUrl()).toBe('https://aster.thinkinai.xyz/portal#/profile/detail');
  expect(getPortalRechargeUrl()).toBe('https://aster.thinkinai.xyz/portal#/');
  expect(getPortalInvitationUrl()).toBe('https://aster.thinkinai.xyz/portal#/invitation');
  expect(getPortalCreditsResetActivityUrl()).toBe('https://aster.thinkinai.xyz/portal#/profile?activity=credits_reset');
  expect(getPortalCreditsResetActivityUrl('credits_final_reward_2026_07')).toBe(
    'https://aster.thinkinai.xyz/portal#/profile?activity=credits_reset&campaignCode=credits_final_reward_2026_07',
  );
});

test('test mode also falls back to the Aster site without an account deployment', () => {
  mockTestMode(true);

  expect(getPortalProfileUrl()).toBe('https://aster.thinkinai.xyz/portal#/profile');
  expect(getPortalCreditsDetailUrl()).toBe('https://aster.thinkinai.xyz/portal#/profile/detail');
  expect(getPortalRechargeUrl()).toBe('https://aster.thinkinai.xyz/portal#/');
  expect(getPortalInvitationUrl()).toBe('https://aster.thinkinai.xyz/portal#/invitation');
  expect(getPortalCreditsResetActivityUrl()).toBe('https://aster.thinkinai.xyz/portal#/profile?activity=credits_reset');
});

test('portal pricing url can include html share keyfrom', () => {
  mockTestMode(false);

  expect(getPortalPricingUrl(PortalPricingKeyfrom.HtmlShare)).toBe(
    'https://aster.thinkinai.xyz/portal#/pricing?keyfrom=html_share',
  );
});

test('portal pricing url can carry a publishing attribution trace', () => {
  mockTestMode(false);

  expect(getPortalPricingUrl(
    PortalPricingKeyfrom.SiteDeployment,
    { traceId: 'attempt-123' },
  )).toBe(
    'https://aster.thinkinai.xyz/portal#/pricing?keyfrom=site_deployment&trace_id=attempt-123',
  );
});

test('enterprise console urls use the selected enterprise context', () => {
  mockTestMode(false);

  expect(getEnterpriseMemberProfileUrl(1001)).toBe(
    'https://aster.thinkinai.xyz/portal#/enterprise/profile/1001',
  );
  expect(getEnterpriseOverviewUrl(1001)).toBe(
    'https://aster.thinkinai.xyz/portal#/enterprise/console/1001/overview',
  );
  expect(getEnterpriseUsageUrl(1001)).toBe(
    'https://aster.thinkinai.xyz/portal#/enterprise/console/1001/usage',
  );
  expect(getEnterpriseBillingUrl(1001)).toBe(
    'https://aster.thinkinai.xyz/portal#/enterprise/console/1001/billing',
  );
  expect(getEnterpriseRechargeUrl(1001)).toBe(
    'https://aster.thinkinai.xyz/portal#/enterprise/console/1001/recharge',
  );
});


test('trial popup targets the penny slide and opens checkout in both environments', () => {
  for (const testMode of [false, true]) {
    mockTestMode(testMode);
    const url = new URL(getPortalSubscriptionTrialUrl('trial/2026', { checkout: true }));
    expect(url.hostname).toBe('aster.thinkinai.xyz');
    const route = new URL(url.hash.slice(1), url.origin);
    expect(route.searchParams.get('banner')).toBe('penny');
    expect(route.searchParams.get('trialCampaign')).toBe('trial/2026');
    expect(route.searchParams.get('trialCheckout')).toBe('1');
    expect(getPortalSubscriptionTrialUrl('trial/2026')).not.toContain('trialCheckout');
    expect(route.searchParams.get('tab')).toBe('subscription');
  }
});

test('penny sidebar links retain attribution and select the subscription banner', () => {
  expect(getClientBannerTargetUrl(
    'https://aster.thinkinai.xyz/portal#/pricing?tab=boost&keyfrom=sidebar',
    '限时 ¥0.01 解锁 1000 积分',
  )).toBe('https://aster.thinkinai.xyz/portal#/pricing?tab=subscription&keyfrom=sidebar&banner=penny');
  expect(getClientBannerTargetUrl(
    'https://aster.thinkinai.xyz/portal?trialCampaign=fall&from=client',
    '体验活动',
  )).toBe('https://aster.thinkinai.xyz/portal?trialCampaign=fall&from=client&banner=penny&tab=subscription');
});

test('unrelated banners keep their configured destinations', () => {
  for (const url of [
    'https://aster.thinkinai.xyz/portal#/invitation',
    'https://example.com/?trialCampaign=fall',
    'https://aster.thinkinai.xyz/portal#/?tab=boost',
  ]) expect(getClientBannerTargetUrl(url, '充值加赠')).toBe(url);
});

test('mobile QR entry falls back to the Aster website without a valid HTTPS download page', () => {
  const officialSite = { kind: MobileAppEntryKind.OfficialSite, url: 'https://aster.thinkinai.xyz/' };
  expect(getMobileAppEntry()).toEqual(officialSite);
  expect(resolveMobileAppEntry('')).toEqual(officialSite);
  expect(resolveMobileAppEntry('   ')).toEqual(officialSite);
  expect(resolveMobileAppEntry('not a url')).toEqual(officialSite);
  expect(resolveMobileAppEntry('http://download.example.com/app')).toEqual(officialSite);
  expect(resolveMobileAppEntry('https://user:password@download.example.com/app')).toEqual(officialSite);
  expect(resolveMobileAppEntry(' https://download.example.com/app ')).toEqual({
    kind: MobileAppEntryKind.AppDownload,
    url: 'https://download.example.com/app',
  });
});
