const { build } = require('esbuild');
const fs = require('node:fs');
const path = require('node:path');
const { buildRemoteWorkers } = require('./build-remote-workers.cjs');
const { prepareDsBot } = require('./prepare-ds-bot.cjs');

const output = path.resolve('dist-desktop');
const options = { entryNames: '[name]', bundle: true, outdir: output, tsconfig: 'desktop-tsconfig.json', logLevel: 'info' };
const nodeOptions = {
  ...options,
  platform: 'node',
  target: 'node24',
  external: ['better-sqlite3', 'cheerio', 'undici', 'pptx-preview', '@napi-rs/*', 'koffi', 'selection-hook', 'playwright-core',
    'bufferutil', 'utf-8-validate', 'discord.js', 'zlib-sync', '@discordjs/opus'],
};

async function buildDesktop() {
  prepareDsBot();
  // Keep the generated Lark API out of the startup script. The two Feishu
  // import() sites load this self-contained bundle on first use.
  const larkLicense = fs.readFileSync(require.resolve('@larksuiteoapi/node-sdk/LICENSE'), 'utf8');
  await build({
    ...nodeOptions,
    entryPoints: { 'lark-sdk': require.resolve('@larksuiteoapi/node-sdk') },
    outExtension: { '.js': '.cjs' },
    minifyWhitespace: true,
    banner: { js: '/* ' + larkLicense + ' */' },
  });
  await build({
    ...nodeOptions,
    entryPoints: ['src/main/main.ts', 'src/main/desktop/index.ts', 'src/main/mcp/appleApps/appleAppsServer.ts'],
    plugins: [{
      name: 'lazy-lark-sdk',
      setup(build) {
        build.onResolve({ filter: /^@larksuiteoapi\/node-sdk$/ }, () => ({ path: './lark-sdk.cjs', external: true }));
      },
    }],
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
