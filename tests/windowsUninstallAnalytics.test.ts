import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, test } from 'vitest';

import { LogReporterEndpoint } from '../src/shared/analytics/constants';
import { UninstallAnalytics } from '../src/shared/analytics/uninstall';

const read = (file: string) => readFileSync(resolve(process.cwd(), file), 'utf8').replace(/\r\n/g, '\n');
const analytics = read('scripts/nsis-uninstall-analytics.nsh');
const installer = read('scripts/nsis-installer.nsh');
const macro = (source: string, name: string) => {
  const start = source.indexOf(`!macro ${name}\n`);
  expect(start).toBeGreaterThanOrEqual(0);
  return source.slice(start, source.indexOf('!macroend', start));
};

describe('Windows uninstall analytics integration contracts', () => {
  test('matches the local snapshot schema and has no reporting destination', () => {
    expect(analytics).toContain(`!define ASTER_UNINSTALL_ANALYTICS_FILE "${UninstallAnalytics.Filename}"`);
    expect(analytics).toContain(`!define ASTER_UNINSTALL_ANALYTICS_SECTION "${UninstallAnalytics.Section}"`);
    expect(analytics).toContain(`!define ASTER_UNINSTALL_ANALYTICS_SCHEMA "${UninstallAnalytics.SchemaVersion}"`);
    expect(LogReporterEndpoint.Active).toBeNull();
    expect(analytics).not.toMatch(/https?:|NSISdl::|inetc::/i);
    expect(installer).toContain('!include "${__FILEDIR__}\\nsis-uninstall-analytics.nsh"');
  });

  test('uses Windows path separators in custom NSIS includes', () => {
    // makensis on Windows splits an !include path only on "\" and then matches the
    // remainder as a file name, so "${__FILEDIR__}/x.nsh" fails to resolve at build time.
    for (const [file, source] of [
      ['scripts/nsis-installer.nsh', installer],
      ['scripts/nsis-uninstall-analytics.nsh', analytics],
    ]) {
      const forwardSlashIncludes = source
        .split('\n')
        .filter((line) => /^\s*!include\s/i.test(line) && line.includes('/'));
      expect(forwardSlashIncludes, file).toEqual([]);
    }
  });

  test('captures after install location validation, before file and optional user-data removal', () => {
    const section = installer.slice(installer.indexOf('Section "Uninstall"'));
    const capture = section.indexOf('!insertmacro AsterPrepareUninstallAnalytics');
    expect(capture).toBeGreaterThan(section.indexOf('StrCmp $0 "$INSTDIR" 0 unFailed'));
    expect(capture).toBeLessThan(section.indexOf('RMDir /r "$INSTDIR\\resources"'));
    expect(section.indexOf('RMDir /r "$APPDATA\\${APP_FILENAME}"'))
      .toBeLessThan(section.indexOf('!insertmacro customUnInstall'));
    expect(macro(installer, 'customUnInstall')).toContain('!insertmacro AsterReportUninstallAnalytics');
    const prepare = macro(analytics, 'AsterPrepareUninstallAnalytics');
    expect(prepare).toContain('${IfNot} ${isUpdated}');
    expect(prepare).toContain('SetShellVarContext current');
    expect(prepare).toContain('SetShellVarContext all');
    expect(prepare).toContain('StrCmp $0 $1 0 AsterUninstallAnalyticsRestoreContext');
    expect(prepare).not.toContain('inetc::');
    expect(prepare).toContain('IfFileExists "$INSTDIR\\${APP_EXECUTABLE_FILENAME}"');
  });

  test('removes the matching snapshot only after a successful uninstall', () => {
    const report = macro(analytics, 'AsterReportUninstallAnalytics');
    const cleanup = report.indexOf('Delete "$asterUninstallAnalyticsPath"');
    for (const guard of [
      '${If} ${isUpdated}',
      'StrCmp $asterSnapshotMatched "" AsterUninstallAnalyticsDone',
      'IfFileExists "$INSTDIR\\${APP_EXECUTABLE_FILENAME}" AsterUninstallAnalyticsDone',
      'IfFileExists "$INSTDIR\\resources\\dist-desktop\\main.js" AsterUninstallAnalyticsDone',
    ]) {
      expect(report.indexOf(guard)).toBeGreaterThanOrEqual(0);
      expect(report.indexOf(guard)).toBeLessThan(cleanup);
    }
    expect(report).not.toMatch(/\/WEAKSECURITY|\/RESUME|MessageBox|Abort|SetErrorLevel/);
  });

  test('includes uninstall contracts in the Windows packaging gate', () => {
    expect(read('scripts/windows-installer.cjs')).toContain('windowsUninstallAnalytics.test.ts');
  });
});
