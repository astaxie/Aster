'use strict';

const fs = require('node:fs');
const { createRequire } = require('node:module');
const path = require('node:path');
const { transformSync } = require('esbuild');
const { buildDsBotClient } = require('./prepare-ds-bot.cjs');

// Both MCP packages import zod/v4. Only share this leaf dependency when the
// entire staged copy matches and Node would resolve it from Aster's resources.
function shareZod(resources, plugin) {
  const nested = path.join(plugin, 'node_modules/zod');
  const shared = path.join(resources, 'node_modules/zod');
  if (!fs.existsSync(nested) || !fs.existsSync(path.join(shared, 'package.json'))) return;
  const parent = createRequire(path.join(plugin, '../shared-state.mjs'));
  const search = parent.resolve.paths('zod').map(directory => path.join(directory, 'zod'));
  if (search.find(directory => fs.existsSync(directory)) !== shared) return;

  for (const entry of fs.readdirSync(nested, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue;
    const file = path.join(entry.parentPath, entry.name);
    const target = path.join(shared, path.relative(nested, file));
    if (!entry.isFile() || !fs.statSync(target, { throwIfNoEntry: false })?.isFile()
      || !fs.readFileSync(file).equals(fs.readFileSync(target))) return;
  }
  fs.rmSync(nested, { recursive: true });
}

function compactDsBot(resources) {
  const root = fs.realpathSync(resources);
  const plugin = path.join(root, 'dsh-bundles/aster-host/plugins/ds-bot');
  const upstream = path.join(plugin, 'node_modules/ds-bot');
  const manifestFile = path.join(upstream, 'package.json');
  const output = path.join(plugin, 'dist/client.js');
  if (root === path.resolve(__dirname, '..') || fs.realpathSync(output) !== output
    || fs.realpathSync(manifestFile) !== manifestFile) {
    throw new Error('DS Bot compaction requires a staged copy');
  }

  const adapter = JSON.parse(fs.readFileSync(path.join(plugin, 'package.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  if (adapter.name !== '@aster/dsh-ds-bot' || adapter.exports?.['./client'] !== './dist/client.js'
    || manifest.name !== 'ds-bot' || manifest.version !== adapter.dependencies?.['ds-bot']
    || manifest.exports?.['./client'] !== './client.js' || !manifest.dsh?.client) {
    throw new Error('Unexpected DS Bot client layout');
  }

  // DSH serves the adapter. Verify it embeds the exact upstream build before
  // dropping the standalone client and its discovery metadata from the host.
  const original = path.join(upstream, 'client.js');
  const template = fs.readFileSync(path.join(plugin, 'client.js'), 'utf8');
  const source = fs.readFileSync(output, 'utf8');
  if (source !== buildDsBotClient(template, fs.readFileSync(original, 'utf8'))) {
    throw new Error('Stale DS Bot client. Run scripts/prepare-ds-bot.cjs first.');
  }
  const { code } = transformSync(source, {
    minifyWhitespace: true,
    legalComments: 'inline',
    charset: 'utf8',
  });
  fs.writeFileSync(output, code);
  delete manifest.exports['./client'];
  delete manifest.dsh.client;
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
  fs.unlinkSync(original);
  shareZod(root, plugin);
}

module.exports = { compactDsBot };
