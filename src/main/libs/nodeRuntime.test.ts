import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const mockDesktopState = vi.hoisted(() => ({
  appPath: process.cwd(),
  isPackaged: false,
  userData: `${process.cwd()}\\.test-node-runtime-user-data`,
}));

vi.mock('@desktop', () => ({
  app: {
    getAppPath: () => mockDesktopState.appPath,
    getName: () => 'Aster',
    getPath: (name: string) => (name === 'userData' ? mockDesktopState.userData : os.tmpdir()),
    isPackaged: mockDesktopState.isPackaged,
  },
}));

import {
  resolveNodePackageCliCommand,
  resolveNodeRuntimeForSpawn,
  selectSpawnableNodeCandidate,
} from './nodeRuntime';

const originalPlatform = process.platform;

function setPlatform(platform: NodeJS.Platform): void {
  Object.defineProperty(process, 'platform', { value: platform });
}

beforeEach(() => {
  mockDesktopState.appPath = fs.mkdtempSync(path.join(os.tmpdir(), 'aster-node-runtime-'));
  mockDesktopState.isPackaged = false;
  mockDesktopState.userData = path.join(os.tmpdir(), 'aster-user-data');
});

afterEach(() => {
  Object.defineProperty(process, 'platform', { value: originalPlatform });
  fs.rmSync(mockDesktopState.appPath, { recursive: true, force: true });
});

describe('selectSpawnableNodeCandidate', () => {
  test('skips Aster bash and cmd shims on Windows and returns node.exe', () => {
    expect(selectSpawnableNodeCandidate([
      'C:\\Users\\demo\\AppData\\Roaming\\Aster\\cowork\\bin\\node',
      'C:\\Users\\demo\\AppData\\Roaming\\Aster\\cowork\\bin\\node.cmd',
      'C:\\Program Files\\nodejs\\node.exe',
    ], 'win32', 'C:\\Users\\demo\\AppData\\Roaming\\Aster')).toBe(
      'C:\\Program Files\\nodejs\\node.exe',
    );
  });

  test('returns null on Windows when only non-native shims are available', () => {
    expect(selectSpawnableNodeCandidate([
      'C:\\Users\\demo\\AppData\\Roaming\\Aster\\cowork\\bin\\node',
      'C:\\Users\\demo\\AppData\\Roaming\\Aster\\cowork\\bin\\node.cmd',
    ], 'win32', 'C:\\Users\\demo\\AppData\\Roaming\\Aster')).toBeNull();
  });

  test('keeps the first command candidate on macOS', () => {
    expect(selectSpawnableNodeCandidate(['/opt/homebrew/bin/node'], 'darwin')).toBe('/opt/homebrew/bin/node');
  });
});

describe('resolveNodeRuntimeForSpawn', () => {
  test('uses real node.exe on Windows when present after Aster shims', () => {
    setPlatform('win32');

    const runtime = resolveNodeRuntimeForSpawn({}, () => [
      'C:\\Users\\demo\\AppData\\Roaming\\Aster\\cowork\\bin\\node',
      'C:\\Program Files\\nodejs\\node.exe',
    ]);

    expect(runtime).toEqual({
      command: 'C:\\Program Files\\nodejs\\node.exe',
      args: [],
      env: {},
    });
  });

  test('falls back to the host Node runtime when Windows only finds the bash shim', () => {
    setPlatform('win32');

    const runtime = resolveNodeRuntimeForSpawn({}, () => [
      'C:\\Users\\demo\\AppData\\Roaming\\Aster\\cowork\\bin\\node',
    ]);

    expect(runtime.command).toBe(process.execPath);
    expect(runtime.args).toEqual([]);
    expect(runtime.env).toEqual({});
  });
});

describe('resolveNodePackageCliCommand', () => {
  test('prefers bundled npm-cli.js through the host Node runtime', () => {
    const npmCli = path.join(mockDesktopState.appPath, 'node_modules', 'npm', 'bin', 'npm-cli.js');
    fs.mkdirSync(path.dirname(npmCli), { recursive: true });
    fs.writeFileSync(npmCli, '');

    const command = resolveNodePackageCliCommand('npm', { PATH: 'ignored' });

    expect(command.command).toBe(process.execPath);
    expect(command.baseArgs).toEqual([npmCli]);
    expect(command.env).toEqual({ PATH: 'ignored' });
    expect(command.shell).toBe(false);
  });
});
