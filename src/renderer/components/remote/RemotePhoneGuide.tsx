import { ArrowUpRightIcon } from '@heroicons/react/20/solid';
import type { RemoteSettingsState } from '@shared/remote/constants';
import { QRCodeSVG } from 'qrcode.react';
import React from 'react';

import { getMobileAppEntry, MobileAppEntryKind, MobilePlatform } from '../../services/endpoints';
import { i18nService } from '../../services/i18n';
import { showToast } from '../../utils/localFileActions';
import { isRemoteControlEnabled, needsRemoteSignIn } from '../settings/remoteControlState';
import { SETTINGS_PRIMARY_BUTTON_CLASS } from '../settings/SettingsLayout';
import { SETTINGS_DESCRIPTION_TEXT, SETTINGS_SECTION_TITLE_TEXT } from '../settings/settingsTypography';
import { RemoteProUpgradeGuide } from './RemoteProUpgradeGuide';

const t = (key: string) => i18nService.t(key);

async function openLink(url: string): Promise<void> {
  try {
    const result = await window.aster.shell.openExternal(url);
    if (result.success) return;
  } catch {
    // Use the same retry message for a rejected shell request.
  }
  showToast(t('remoteOpenLinkFailed'));
}

class MobileEntryQrBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render(): React.ReactNode {
    return this.state.failed ? <span role="status">{t('remoteQrUnavailable')}</span> : this.props.children;
  }
}

function MobileLink({ url, label, size }: { url: string; label: string; size: number }) {
  return (
    <button type="button" aria-label={label} title={url} onClick={() => { void openLink(url); }}
      className="group flex max-w-full flex-col items-center gap-1.5 rounded-lg focus-visible:ring-2 focus-visible:ring-primary/40">
      <MobileEntryQrBoundary>
        <span className="rounded-xl bg-white p-1 shadow-sm ring-1 ring-black/[0.06] dark:ring-white/10">
          <QRCodeSVG value={url} size={size} marginSize={4} bgColor="#FFFFFF" fgColor="#000000" title={label + ': ' + url} />
        </span>
      </MobileEntryQrBoundary>
      <span className="text-xs font-medium leading-4 text-foreground underline-offset-2 group-hover:underline">
        {label}<ArrowUpRightIcon aria-hidden="true" className="ml-0.5 inline h-3 w-3" />
      </span>
    </button>
  );
}

interface Props {
  state: RemoteSettingsState | null;
  onLogin?: () => void;
  busy: boolean;
  compact?: boolean;
}

export function RemotePhoneGuide({ state, onLogin, busy, compact = false }: Props): React.ReactElement | null {
  if (!state || state.accountTransitionPending) return null;
  const signIn = needsRemoteSignIn(state);
  const requiresPro = !signIn && state.cloudSyncEntitled === false;
  const ready = !signIn && !requiresPro;
  const ios = getMobileAppEntry(MobilePlatform.IOS);
  const android = getMobileAppEntry(MobilePlatform.Android);
  const hasIOS = ios.kind === MobileAppEntryKind.AppDownload;
  const hasAndroid = android.kind === MobileAppEntryKind.AppDownload;
  const shared = hasIOS && hasAndroid && ios.url === android.url;
  const separateLinks = !shared && (hasIOS || hasAndroid);
  const titleClass = (compact ? 'text-sm' : SETTINGS_SECTION_TITLE_TEXT) + ' font-semibold text-foreground';

  return (
    <div className={compact ? 'mt-4 space-y-3 text-xs leading-5 text-secondary'
      : 'remote-devices-banner space-y-4 rounded-xl border border-border px-5 py-4 text-secondary ' + SETTINGS_DESCRIPTION_TEXT}>
      {!ready && (
        <div>
          <p className={titleClass}>{t('remoteProGuideTitle')}</p>
          <p className="mt-1">{t('remoteProRequired')}</p>
          {signIn && onLogin && (
            <button type="button" className={SETTINGS_PRIMARY_BUTTON_CLASS + ' mt-3'} disabled={busy} onClick={onLogin}>
              {t('login')}
            </button>
          )}
          {requiresPro && <RemoteProUpgradeGuide key={state.accountEpoch} state={state} openLink={openLink} />}
        </div>
      )}
      <div className={(!ready ? 'border-t border-border pt-3 ' : '') + (compact ? 'space-y-3' : 'flex flex-wrap items-center gap-4')}>
        <div className="min-w-0 flex-1 basis-52 space-y-1">
          <p className={ready ? titleClass : 'font-medium text-foreground'}>
            {t(ready ? 'remoteDevicesBannerTitle' : 'remoteProGuideDownloadTitle')}
          </p>
          {hasIOS && hasAndroid ? (
            <p>{t(ready ? 'remoteDevicesBannerDownloadDescription' : 'remoteDownloadAfterPro')}</p>
          ) : (
            <p>{t(hasIOS ? 'remoteAndroidPending' : hasAndroid ? 'remoteIOSPending' : 'remoteDevicesBannerWebsiteDescription')}</p>
          )}
          {ready && <p>{t(isRemoteControlEnabled(state) ? 'remoteQrAppDownloadHint' : 'remoteEnableAndConnect')}</p>}
          {!ready && !(hasIOS && hasAndroid) && <p>{t('remoteAlreadyInstalled')}</p>}
        </div>
        {ready && (
          <div className="flex flex-wrap items-start justify-center gap-4">
            {separateLinks ? (
              <>
                {hasIOS && <MobileLink url={ios.url} label={t('remoteDownloadIOS')} size={104} />}
                {hasAndroid && <MobileLink url={android.url} label={t('remoteDownloadAndroid')} size={104} />}
              </>
            ) : (
              <MobileLink url={ios.url} label={t(shared ? 'remoteQrAppDownload' : 'remoteQrOfficialSite')} size={compact ? 128 : 92} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
