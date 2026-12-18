'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const plugin = path.resolve(__dirname, '../dsh-bundles/aster-host/plugins/ds-bot');
const upstream = path.join(plugin, 'node_modules/ds-bot');

// DSH supplies the peer services when loading the host bundle. Installing a
// second copy beside DS Bot would give it a separate Cordis service registry.
function ensureDependencies() {
  const lock = require(path.join(plugin, 'npm-shrinkwrap.json'));
  const manifest = require(path.join(plugin, 'package.json'));
  if (lock.packages['node_modules/ds-bot'].version !== manifest.dependencies['ds-bot']) {
    throw new Error('DS Bot version differs from its npm-shrinkwrap.json');
  }
  const installed = Object.entries(lock.packages).every(([dir, dependency]) => {
    if (dir === '' || dependency.dev || dependency.devOptional || dependency.optional) return true;
    const file = path.join(plugin, dir, 'package.json');
    return fs.existsSync(file) && JSON.parse(fs.readFileSync(file, 'utf8')).version === dependency.version;
  });
  if (installed) return;
  const npm = path.resolve(__dirname, '../node_modules/npm/bin/npm-cli.js');
  execFileSync(process.execPath, [npm, 'ci', '--legacy-peer-deps', '--ignore-scripts',
    '--omit=dev', '--no-audit', '--no-fund', '--prefer-offline'], { cwd: plugin, stdio: 'inherit' });
}

function replaceOnce(source, anchor, replacement) {
  if (!source.includes(anchor) || source.indexOf(anchor) !== source.lastIndexOf(anchor)) {
    throw new Error(`Expected exactly one DS Bot integration marker: ${anchor}`);
  }
  return source.replace(anchor, () => replacement);
}

// Upstream also sends plain DSH attachments to a vision model. Scope that
// middleware to Bot sessions after the cold-start ownership map has loaded.
function scopeImageHandling() {
  const file = path.join(upstream, 'src/host/images.js');
  const source = fs.readFileSync(file, 'utf8');
  const anchor = 'async function* imagesAsTextOrPass() {\n      await rt.load()';
  const scoped = `${anchor}\n      // Aster: leave ordinary DSH attachments to the selected model.\n      if (!isTeamSession(options.sessionId)) return yield* next()`;
  if (!source.includes(scoped)) fs.writeFileSync(file, replaceOnce(source, anchor, scoped));
}

function buildDsBotClient(template, client) {
  // The inbox uses a generic repair label for Bots that are waiting for a
  // model. Use the client's existing localized model selection prompt.
  const labels = replaceOnce(client, '"room-paused": "Paused"\n};',
    '"room-paused": "Paused",\n  model: "Choose a model to start"\n};');
  // Register both dictionaries before the first render, using original English
  // message keys for the plugin's locale service and host error lookups.
  const localeInit = 'registerLocalePack("zh", { dict: ZH, hostErrors: HOST_ERRORS });';
  const localized = replaceOnce(labels, localeInit, [
    // English is the upstream fallback, not a lazy language in SUPPORTED_LOCALES.
    'loadedPacks.set("en", { dict: colleagueLabels(ZH, HOST_ERRORS) });',
    localeInit,
  ].join('\n'));
  const hostLabels = replaceOnce(localized, 'if (lang === "en") return message;',
    'if (lang === "en") return loadedPacks.get("en")?.dict[message] ?? message;');
  const sidebar = replaceOnce(hostLabels, '{ style: { fontWeight: 600, fontSize: 14 } }, "DS Bot");',
    '{ style: { fontWeight: 600, fontSize: 14 } }, t("My Bots"));');
  const title = replaceOnce(sidebar, 'if (document2.title !== "DS Bot") document2.title = "DS Bot";',
    'if (document2.title !== "Aster") document2.title = "Aster";');
  // Bind at the source of the sidebar actions. This also works when the sidebar
  // is collapsed or another workspace mode temporarily owns the slot.
  const inject = 'const sidebarInject = () => ({ actions, hooks: { ...face().hooks, botCompletions } });';
  const navigation = replaceOnce(title, inject,
    inject + '\n  ctx.effect(() => followNavigation(ctx, face()), "Aster colleague navigation");');
  const registration = replaceOnce(navigation, 'window.__ModuleLoader__.load({', 'registerBotClient({');
  return replaceOnce(template, '/* ASTER_DS_BOT_CLIENT */', registration);
}

function prepareDsBot() {
  ensureDependencies();
  scopeImageHandling();
  const template = fs.readFileSync(path.join(plugin, 'client.js'), 'utf8');
  const client = fs.readFileSync(path.join(upstream, 'client.js'), 'utf8');
  const source = buildDsBotClient(template, client);
  const output = path.join(plugin, 'dist/client.js');
  if (fs.existsSync(output) && fs.readFileSync(output, 'utf8') === source) return;
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, source);
}

if (require.main === module) prepareDsBot();
module.exports = { buildDsBotClient, prepareDsBot };
