import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

import { expect, test } from 'vitest';

const require = createRequire(import.meta.url);
const { createDshRuntimeFilter } = require('../scripts/dsh-runtime-payload.cjs');
const { includeRuntime } = require('../scripts/package-desktop.cjs');

test('staging a DSH runtime retains executable sources and the target native builds', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aster-dsh-payload-'));
  const root = path.join(tmp, 'runtime');
  const output = path.join(tmp, 'resources');
  const plugin = 'node_modules/@deepseek-ai/dsh-client-ui-chat';
  const acl = 'node_modules/@deepseek-ai/dsh-sandbox-windows-acl';
  const cua = 'node_modules/@deepseek-ai/dsh-experimental-cua-macos';
  const office = 'node_modules/@deepseek-ai/libreoffice-kit';
  const dsh = { version: '0.2.2-rc.5' };
  const packages = {
    [plugin]: dsh,
    [acl]: dsh,
    [cua]: dsh,
    [office]: { version: '0.2.3' },
    'node_modules/openai': { version: '7.59.0' },
    'node_modules/zod': { version: '5.0.0' },
    'node_modules/@anthropic-ai/sdk': { version: '0.129.0' },
  };
  const keep = [
    plugin + '/lib/index.js', plugin + '/src/client/icon.svg', plugin + '/LICENSE',
    plugin + '/node_modules/another/src/file.ts', acl + '/lib/index.js', acl + '/src/runner.ts',
    cua + '/native/bin/darwin-x64/Helper.app/Contents/MacOS/tool',
    office + '/frame-forwarding/prebuilds/darwin-x64/frame-forwarding.node',
    'node_modules/openai/index.js', 'node_modules/openai/src/NOTICE',
    'node_modules/zod/index.js', 'node_modules/zod/src/new.ts',
    'node_modules/@anthropic-ai/sdk/src/no-compiled-entry.ts',
    'node_modules/unknown/src/tool.ts', 'package-manager/pnpm/src/worker.ts', 'docs/sample.ts',
  ];
  const omit = [
    plugin + '/src/client/app.tsx', plugin + '/src/index.ts', plugin + '/lib/index.js.map',
    cua + '/native/bin/darwin-arm64/Helper.app/Contents/MacOS/tool',
    office + '/frame-forwarding/prebuilds/win32-x64/frame-forwarding.node',
    'node_modules/openai/src/api.ts',
  ];
  try {
    for (const file of [...keep, ...omit]) {
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      fs.writeFileSync(path.join(root, file), file);
    }
    const metadata = path.join(root, 'runtime-build-info.json');
    fs.writeFileSync(metadata, JSON.stringify({ dshVersion: dsh.version, platform: 'darwin', arch: 'x64' }));
    fs.writeFileSync(path.join(root, 'package-lock.json'), JSON.stringify({ packages }));
    fs.cpSync(root, output, { recursive: true, filter: createDshRuntimeFilter(root, includeRuntime) });
    for (const file of keep) expect(fs.readFileSync(path.join(output, file), 'utf8')).toBe(file);
    for (const file of omit) expect(fs.existsSync(path.join(output, file)), file).toBe(false);

    fs.writeFileSync(metadata, JSON.stringify({ dshVersion: '0.3.0' }));
    const upgraded = createDshRuntimeFilter(root, includeRuntime);
    expect(upgraded(path.join(root, plugin, 'src/index.ts'))).toBe(true);
    expect(upgraded(path.join(root, plugin, 'lib/index.js.map'))).toBe(false);
  } finally {
    fs.rmSync(tmp, { force: true, recursive: true });
  }
});
