import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

import { expect, test } from 'vitest';

const require = createRequire(import.meta.url);
const { copyProductionDependencies, includeRuntime, layout, verifyPayload } = require('../scripts/package-desktop.cjs');

test('the native launcher, host and worker paths stay relative to the app', () => {
  const { resources, executable } = layout('out');
  if (process.platform === 'darwin') {
    expect(resources).toBe(path.join('out', 'Aster.app/Contents/Resources'));
    expect(executable).toBe(path.join('out', 'Aster.app/Contents/MacOS/Aster'));
  } else {
    expect(resources).toBe(path.join('out', 'resources'));
    expect(executable).toBe(path.join('out', process.platform === 'win32' ? 'Aster.exe' : 'aster'));
  }
  expect(() => verifyPayload(resources)).toThrow('Missing or empty desktop worker');
  for (const name of ['Makefile', 'config.gypi']) {
    expect(includeRuntime(path.join('better-sqlite3', 'build', name))).toBe(false);
  }
  expect(includeRuntime(path.join('better-sqlite3', 'build', 'Release', 'better_sqlite3.node'))).toBe(true);
  for (const file of ['.bin', 'index.js.map', 'parser.d.ts', '.env', '.env.local']) expect(includeRuntime(file)).toBe(false);
  for (const file of ['lib/bin.js', 'better_sqlite3.node', 'pnpm.cjs', 'LICENSE']) expect(includeRuntime(file)).toBe(true);
});

test('the macOS application owns a separate Aster identity and URL scheme', () => {
  const info = require('../scripts/mac-info.json');
  expect(info.CFBundleIdentifier).toBe('app.aster.desktop');
  expect(info.CFBundleDisplayName).toBe('Aster');
  expect(info.CFBundleExecutable).toBe('Aster');
  expect(info.CFBundleURLTypes).toEqual([{ CFBundleURLName: info.CFBundleIdentifier, CFBundleURLSchemes: ['aster'] }]);
});

test('copies native modules, CLI dependencies and platform packages from a locked installation', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gpui-package-'));
  const output = path.join(root, 'out');
  const packages = {
    'node_modules/better-sqlite3': {},
    'node_modules/@napi-rs/canvas-darwin-arm64': { optional: true },
    'node_modules/@napi-rs/canvas-win32-x64-msvc': { optional: true },
    'node_modules/npm': {},
    'node_modules/npm/node_modules/semver': {},
    'node_modules/vite': { dev: true },
  };
  try {
    fs.writeFileSync(path.join(root, 'package-lock.json'), JSON.stringify({ packages }));
    for (const name of Object.keys(packages)) {
      if (name.includes('win32')) continue;
      fs.mkdirSync(path.join(root, name), { recursive: true });
      fs.writeFileSync(path.join(root, name, 'index.js'), name);
    }
    copyProductionDependencies(root, output);
    for (const name of Object.keys(packages)) {
      expect(fs.existsSync(path.join(output, name, 'index.js'))).toBe(!name.includes('win32') && !name.includes('vite'));
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
