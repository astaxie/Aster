import { app } from '@desktop';

export type AutoLaunchStatus = ReturnType<typeof getAutoLaunchStatus>;

export function getAutoLaunchStatus() {
  const { openAtLogin, status, executableWillLaunchAtLogin, launchItems } = app.getLoginItemSettings();
  return { enabled: openAtLogin, openAtLogin, status, executableWillLaunchAtLogin, launchItems };
}

export function setAutoLaunchEnabled(enabled: boolean): void {
  app.setLoginItemSettings({ openAtLogin: enabled });
}

export function isAutoLaunched(): boolean {
  try {
    if (process.platform === 'darwin') {
      const settings = app.getLoginItemSettings();
      return settings.wasOpenedAtLogin || false;
    }
    return process.argv.includes('--auto-launched');
  } catch (error) {
    console.error('[AutoLaunch] Failed to check auto-launch status:', error);
    return false;
  }
}
