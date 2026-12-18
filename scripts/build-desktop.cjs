const { build } = require('esbuild');
const fs = require('node:fs');
const path = require('node:path');
const { buildRemoteWorkers } = require('./build-remote-workers.cjs');
const { prepareDsBot } = require('./prepare-ds-bot.cjs');

const output = path.resolve('dist-desktop');
const options = { entryNames: '[name]', bundle: true, outdir: output, tsconfig: 'desktop-tsconfig.json', logLevel: 'info' };
async function buildDesktop() {
  prepareDsBot();
  await build({
    ...options,
    entryPoints: ['src/main/main.ts', 'src/main/desktop/index.ts', 'src/main/mcp/appleApps/appleAppsServer.ts'],
    platform: 'node',
    target: 'node24',
    external: ['better-sqlite3', 'pptx-preview', '@napi-rs/*', 'koffi', 'selection-hook', 'playwright-core',
      'bufferutil', 'utf-8-validate', 'discord.js', 'zlib-sync', '@discordjs/opus'],
  });
  fs.copyFileSync('node_modules/silk-wasm/lib/silk.wasm', path.join(output, 'silk.wasm'));
  await build({
    ...options,
    entryPoints: ['preload', 'appQuitConfirmationPreload', 'office/word/wordPanelPreload',
      'browserAnnotationPreload', 'browserCredentials/agentBrowserCredentialPreload',
      'browserCredentials/manualCredentialCapturePreload'].map(file => `src/main/${file}.ts`),
    platform: 'browser',
    target: 'es2022',
    define: { 'process.platform': JSON.stringify(process.platform), 'process.arch': JSON.stringify(process.arch) },
  });
  await buildRemoteWorkers(output);
}
buildDesktop().catch(error => { console.error(error); process.exitCode = 1; });
