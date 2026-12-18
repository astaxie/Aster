import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

vi.mock('@desktop', () => ({
  app: {
    getPath: () => appContents,
    getAppPath: () => hostProcess.cwd(),
  },
}));
vi.mock('./claudeSettings', () => ({}));
vi.mock('./coworkLogger', () => ({ coworkLog: vi.fn() }));
vi.mock('./pythonRuntime', () => ({}));
vi.mock('./systemProxy', () => ({}));

const hostProcess = process;
let appContents: string;

beforeEach(() => {
  vi.resetModules();
  appContents = fs.mkdtempSync(path.join(os.tmpdir(), 'aster node runtime '));
  vi.stubGlobal('process', {
    ...hostProcess,
    platform: 'darwin',
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  fs.rmSync(appContents, { recursive: true, force: true });
});

test.skipIf(process.platform === 'win32')('launches bundled Node through the generated shell shim', async () => {
  const { ensureNodeShim } = await import('./coworkUtil');
  const shim = ensureNodeShim(hostProcess.execPath)!;
  const output = execFileSync(path.join(shim, 'node'), ['-p', 'process.execPath'], {
    env: { PATH: '/usr/bin:/bin', ASTER_NODE_PATH: hostProcess.execPath },
    encoding: 'utf8',
  });
  expect(output.trim()).toBe(hostProcess.execPath);
});

test('both Windows npx shims apply the preload only to the requested connector package', async () => {
  vi.stubGlobal('process', { ...hostProcess, platform: 'win32' });
  const npmDir = path.join(appContents, '安装 目录', 'bin');
  fs.mkdirSync(npmDir, { recursive: true });
  const npx = path.join(npmDir, 'npx-cli.js');
  fs.writeFileSync(npx, `
    console.log(JSON.stringify({
      argv: process.argv.slice(1),
      nodeOptions: process.env.NODE_OPTIONS,
      npmOptions: process.env.npm_config_node_options,
    }));
  `);
  const { ensureNodeShim } = await import('./coworkUtil');
  const shim = ensureNodeShim(hostProcess.execPath, npmDir)!;
  expect(fs.readFileSync(path.join(shim, 'npx.cmd'), 'utf8')).toContain('"%~dp0npx.cjs" %*');
  expect(fs.readFileSync(path.join(shim, 'npx'), 'utf8')).toContain('"$SCRIPT_DIR/npx.cjs" "$@"');
  function invoke(args: string[]) {
    const output = execFileSync(hostProcess.execPath, [path.join(shim, 'npx.cjs'), ...args], {
      env: { ...hostProcess.env, NODE_OPTIONS: '--no-warnings', npm_config_node_options: '--trace-warnings' },
      encoding: 'utf8',
    });
    return JSON.parse(output);
  }
  for (const pkg of ['@wecom/cli@1.3.4', '@larksuite/cli@1.0.100', 'dingtalk-workspace-cli@1.0.70']) {
    const args = ['--yes', pkg, 'arg with spaces', '中文'];
    const result = invoke(args);
    expect(result.argv).toEqual([npx, ...args]);
    expect(result.nodeOptions).toMatch(/^--no-warnings .*windows-hide\.cjs"/);
    expect(result.npmOptions).toMatch(/^--trace-warnings .*windows-hide\.cjs"/);
  }
  const args = ['--yes', 'other-cli', '@wecom/cli@1.3.4'];
  expect(invoke(args)).toEqual({ argv: [npx, ...args], nodeOptions: '--no-warnings', npmOptions: '--trace-warnings' });
});
