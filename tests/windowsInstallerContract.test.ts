import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { expect, test } from 'vitest';

import { LegacyDesktop } from '../src/shared/migration/legacyDesktop';

const require = createRequire(import.meta.url);
const { webUrl } = require('../scripts/windows-installer.cjs');
const installer = readFileSync('scripts/nsis-installer.nsh', 'utf8');

test('checks the staged GPUI, Node and DSH launch files before swapping directories', () => {
  const update = installer.indexOf('update:');
  for (const file of ['Aster.exe', 'resources\\node.exe', 'resources\\dist-desktop\\main.js', 'resources\\dsh-runtime\\lib\\bin.js']) {
    const check = installer.indexOf(`IfFileExists "$stage\\${file}" 0 failed`);
    expect(check).toBeGreaterThan(0);
    expect(check).toBeLessThan(update);
  }
  expect(installer).toContain('Rename "$backup\\resources" "$INSTDIR\\resources"');
  expect(installer).toContain('Rename "$backup\\Aster.exe" "$INSTDIR\\Aster.exe"');
  expect(installer).toContain('RequestExecutionLevel user');
  expect(installer).toContain('Software\\Classes\\Applications\\Aster.exe\\shell\\open\\command');
  expect(installer).toContain('Software\\Classes\\aster\\shell\\open\\command');
  expect(installer).toContain('InstallDir "$LOCALAPPDATA\\Programs\\Aster"');
  expect(installer).toContain('ReadRegStr $0 HKCU "Software\\Aster" InstallLocation');
  expect(installer.toLowerCase()).not.toContain(LegacyDesktop.Id);
  expect(installer).not.toContain('RMDir /r "$INSTDIR"');
});

test('the web bootstrap verifies a pinned digest before unpacking the signed setup', () => {
  const script = readFileSync('scripts/nsis-web.nsi', 'utf8');
  const hash = script.indexOf('Get-FileHash -Algorithm SHA256');
  expect(hash).toBeGreaterThan(0);
  expect(script.indexOf('7za.exe" x')).toBeGreaterThan(hash);
  expect(webUrl('https://example.org/channel/package.7z')).toBe('https://example.org/channel/package.7z');
  for (const url of ['http://example.org', 'https://example.org/?token=123', "https://example.org/'"]) {
    expect(() => webUrl(url)).toThrow();
  }
});
