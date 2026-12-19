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

test('the packaged native addons retain compatible binaries, fallback builds and licenses', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gpui-native-package-'));
  const output = path.join(root, 'out');
  const host = process.platform + '-' + process.arch;
  const foreign = process.platform === 'darwin' ? 'win32-x64' : 'darwin-arm64';
  const packages = {
    'node_modules/better-sqlite3': {},
    'node_modules/selection-hook': {},
    'node_modules/utf-8-validate': {},
    'node_modules/npm': {},
  };
  const keep = [
    'better-sqlite3/prebuilds/' + host + '.node',
    'better-sqlite3/build/Release/better_sqlite3.node',
    'selection-hook/prebuilds/' + host + '/selection-hook.node',
    'selection-hook/prebuilds/' + host + '+other/selection-hook.node',
    'utf-8-validate/deps/is_utf8/LICENSE-MIT',
    'npm/node_modules/other/src/addon.cpp',
    'npm/node_modules/other/prebuilds/' + foreign + '.node',
  ];
  const omit = [
    'better-sqlite3/prebuilds/' + foreign + '.node',
    'better-sqlite3/deps/sqlite3/sqlite3.c',
    'selection-hook/prebuilds/' + foreign + '/selection-hook.node',
    'selection-hook/src/addon.cpp',
  ];
  if (process.platform === 'linux') keep.push('better-sqlite3/prebuilds/linuxmusl-' + process.arch + '.node');
  try {
    fs.writeFileSync(path.join(root, 'package-lock.json'), JSON.stringify({ packages }));
    for (const file of [...keep, ...omit]) {
      const source = path.join(root, 'node_modules', file);
      fs.mkdirSync(path.dirname(source), { recursive: true });
      fs.writeFileSync(source, file);
    }
    copyProductionDependencies(root, output);
    for (const file of keep) expect(fs.readFileSync(path.join(output, 'node_modules', file), 'utf8')).toBe(file);
    for (const file of omit) expect(fs.existsSync(path.join(output, 'node_modules', file))).toBe(false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
