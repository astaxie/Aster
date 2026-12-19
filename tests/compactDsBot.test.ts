import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';

import { expect, onTestFinished, test, vi } from 'vitest';

const require = createRequire(import.meta.url);
const { compactDsBot } = require('../scripts/compact-ds-bot.cjs');
const { buildDsBotClient } = require('../scripts/prepare-ds-bot.cjs');
const adapter = path.resolve(__dirname, '../dsh-bundles/aster-host/plugins/ds-bot');

// Exercise the real adapter without requiring an installed DSH runtime in CI.
const standalone = `/*! Client attribution */
window.__ModuleLoader__.load({ factory() {
  const labels = { "room-paused": "Paused"
};
  function init() {
    registerLocalePack("zh", { dict: ZH, hostErrors: HOST_ERRORS });
    if (lang === "en") return message;
    title({ style: { fontWeight: 600, fontSize: 14 } }, "DS Bot");
    if (document2.title !== "DS Bot") document2.title = "DS Bot";
    const sidebarInject = () => ({ actions, hooks: { ...face().hooks, botCompletions } });
  }
  return { inject: ['web'], apply: init };
} });`;

function stage() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'aster-bot-')));
  onTestFinished(() => fs.rmSync(root, { recursive: true, force: true }));
  const plugin = path.join(root, 'dsh-bundles/aster-host/plugins/ds-bot');
  const upstream = path.join(plugin, 'node_modules/ds-bot');
  const output = path.join(plugin, 'dist/client.js');
  const original = path.join(upstream, 'client.js');
  fs.mkdirSync(upstream, { recursive: true });
  fs.mkdirSync(path.dirname(output));
  for (const name of ['package.json', 'client.js', 'LICENSE', 'NOTICE']) {
    fs.copyFileSync(path.join(adapter, name), path.join(plugin, name));
  }
  const version = require(path.join(adapter, 'package.json')).dependencies['ds-bot'];
  fs.writeFileSync(path.join(upstream, 'package.json'), JSON.stringify({
    name: 'ds-bot', version, exports: { '.': './plugin.js', './client': './client.js' },
    dsh: { client: { platform: 'web' }, bundle: { patch: './cordis.patch.yml' } },
  }));
  fs.writeFileSync(original, standalone);
  fs.writeFileSync(output, buildDsBotClient(fs.readFileSync(path.join(plugin, 'client.js'), 'utf8'), standalone));
  const zod = path.join(plugin, 'node_modules/zod');
  const shared = path.join(root, 'node_modules/zod');
  for (const directory of [zod, shared]) {
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, 'package.json'), JSON.stringify({ name: 'zod', version: '4.0.0' }));
    fs.writeFileSync(path.join(directory, 'v4.js'), 'module.exports = {}');
  }
  return { root, plugin, upstream, output, original, zod, shared };
}

test('ships a single working client and resolves MCP dependencies from the staged app', () => {
  const { root, plugin, upstream, output, original, zod, shared } = stage();
  compactDsBot(root);
  expect(fs.existsSync(original)).toBe(false);
  expect(fs.existsSync(zod)).toBe(false);
  const mcp = createRequire(path.join(plugin, 'node_modules/@modelcontextprotocol/client/index.js'));
  expect(mcp.resolve('zod/v4')).toBe(path.join(shared, 'v4.js'));
  const manifest = JSON.parse(fs.readFileSync(path.join(upstream, 'package.json'), 'utf8'));
  expect(manifest.exports).toEqual({ '.': './plugin.js' });
  expect(manifest.dsh).toEqual({ bundle: { patch: './cordis.patch.yml' } });
  const source = fs.readFileSync(output, 'utf8');
  expect(source).toContain('Client attribution');
  for (const hash of ['', '#aster-bots=1']) {
    const load = vi.fn();
    vm.runInNewContext(source, { URLSearchParams, window: { location: { hash }, __ModuleLoader__: { load } } });
    expect(load).toHaveBeenCalledOnce();
    const client = load.mock.calls[0][0];
    expect(client.id).toBe('@aster/dsh-ds-bot');
    expect(client.factory().inject).toEqual(hash ? ['web', 'locale'] : undefined);
  }
});

test('keeps a private dependency if the app has different code at the same version', () => {
  const { root, zod, shared } = stage();
  fs.writeFileSync(path.join(shared, 'v4.js'), 'module.exports = { patched: true }');
  compactDsBot(root);
  expect(fs.readFileSync(path.join(zod, 'v4.js'), 'utf8')).toBe('module.exports = {}');
});

test('rejects an outdated adapter before deleting its build input', () => {
  const { root, output, original } = stage();
  fs.writeFileSync(output, 'stale');
  expect(() => compactDsBot(root)).toThrow('Stale DS Bot client');
  expect(fs.readFileSync(original, 'utf8')).toBe(standalone);
});
