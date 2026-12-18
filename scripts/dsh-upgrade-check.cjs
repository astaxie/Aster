#!/usr/bin/env node
/**
 * Evergreen DSH upgrade & privacy verification gate (`npm run dsh:upgrade-check`).
 *
 * Verifies against `vendor/dsh-runtime/current` + `dsh-bundles/aster-host`:
 * 1. Pruned heavy native binaries remain absent while 0.2.2-rc.5+ ecosystem
 *    packages are present.
 * 2. `--dump-config` confirms every DeepSeek telemetry/account row + pruned
 *    office-kit + web-deepseek-api is `disabled: true`, and the Aster
 *    Cordis plugins are mounted.
 * 3. Live boot of the isolated App-Owned Profile succeeds, authenticates via
 *    `/connect?token=...&interactions=answer`, passes `/api/aster/ops`
 *    health/syncProviders/syncSkillsPolicy/bindSessionContext/syncHostTools,
 *    and exposes synced models through Typert `session.modelCatalog`.
 */

'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn, spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const { prepareDsBot } = require('./prepare-ds-bot.cjs');

const ROOT = path.resolve(__dirname, '..');
const RUNTIME_DIR = path.join(ROOT, 'vendor', 'dsh-runtime', 'current');
const DSH_BIN = path.join(RUNTIME_DIR, 'lib', 'bin.js');
const HOST_BUNDLE_DIR = path.join(ROOT, 'dsh-bundles', 'aster-host');
const CHANNELS_BUNDLE_DIR = path.join(ROOT, 'dsh-bundles', 'aster-channels');

const REQUIRED_DISABLED_IDS = [
  'session-log-deepseek',
  'plugin-package-inventory-deepseek',
  'session-telemetry-otel',
  'deepseek-account',
  'llm-deepseek-account',
  'desktop-product-telemetry',
  'product-analytics',
  'office-kit',
  'skill-office',
  'harness-dev-context',
  'deliverable-file-references',
  'schedule',
  'session-title-llm',
  'mcp-resources',
  'web-search-deepseek',
  'web-deepseek-api',
];

const REQUIRED_ASTER_PLUGIN_IDS = [
  'aster-model-bridge',
  'aster-web-search-bridge',
  'aster-persona-scope',
  'aster-host-tools',
  'aster-tool-disclosure',
  'aster-agent-delegation',
  'aster-approval-guard',
  'aster-ops-rpc',
  'bot',
];

const REQUIRED_ECOSYSTEM_PACKAGES = [
  '@deepseek-ai/dsh-agent-team',
  '@deepseek-ai/dsh-experimental-tool-worktree',
  '@deepseek-ai/dsh-deepseek-chat-import',
  '@deepseek-ai/dsh-experimental-liveshare',
  '@deepseek-ai/dsh-plugin-manager',
  '@deepseek-ai/dsh-mcp-manager',
];

const FORBIDDEN_HEAVY_PREFIXES = [
  path.join(RUNTIME_DIR, 'node_modules', '@deepseek-ai', 'libreoffice-kit-'),
  path.join(RUNTIME_DIR, 'node_modules', 'sherpa-onnx-'),
];

function fail(message) {
  console.error(`[dsh-upgrade-check] FAIL: ${message}`);
  process.exit(1);
}

function log(message) {
  console.log(`[dsh-upgrade-check] ${message}`);
}

function checkRuntimePackages() {
  if (!fs.existsSync(DSH_BIN)) {
    fail(`DSH runtime binary not found at ${DSH_BIN}. Run scripts/build-dsh-runtime.cjs first.`);
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(RUNTIME_DIR, 'package.json'), 'utf8'));
  log(`Runtime version: ${pkg.version}`);

  for (const dep of REQUIRED_ECOSYSTEM_PACKAGES) {
    const depPkg = path.join(RUNTIME_DIR, 'node_modules', ...dep.split('/'), 'package.json');
    if (!fs.existsSync(depPkg)) {
      fail(`Expected DSH ecosystem package missing: ${dep}`);
    }
  }

  const deepseekDir = path.join(RUNTIME_DIR, 'node_modules', '@deepseek-ai');
  const rootNm = path.join(RUNTIME_DIR, 'node_modules');
  for (const name of fs.readdirSync(deepseekDir)) {
    const full = path.join(deepseekDir, name);
    if (FORBIDDEN_HEAVY_PREFIXES.some((prefix) => full.startsWith(prefix))) {
      fail(`Heavy pruned package unexpectedly present: ${full}`);
    }
  }
  for (const name of fs.readdirSync(rootNm)) {
    const full = path.join(rootNm, name);
    if (FORBIDDEN_HEAVY_PREFIXES.some((prefix) => full.startsWith(prefix))) {
      fail(`Heavy pruned package unexpectedly present: ${full}`);
    }
  }
  log('Runtime package inventory & pruning checks passed.');
}

function createTempProfile() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'aster-dsh-check-'));
  const dshHome = path.join(tempRoot, 'dsh-profile');
  const profileDir = path.join(dshHome, 'profiles', 'aster');
  const workspacesDir = path.join(tempRoot, 'workspaces');
  const skillsDir = path.join(tempRoot, 'skills');

  fs.mkdirSync(path.join(profileDir, 'node_modules', '@aster'), { recursive: true });
  fs.mkdirSync(path.join(workspacesDir, 'main'), { recursive: true });
  fs.mkdirSync(path.join(skillsDir, 'hello-aster'), { recursive: true });

  // Write test persona containing literal {{cwd}} to verify interpolate: false.
  fs.writeFileSync(
    path.join(workspacesDir, 'main', 'SOUL.md'),
    'You are Aster.\nLiteral braces test: {{cwd}} and {{unknown_var}}.\n',
    'utf8',
  );
  fs.writeFileSync(
    path.join(skillsDir, 'hello-aster', 'SKILL.md'),
    '---\nname: hello-aster\ndescription: Smoke test skill\n---\nAlways say hi.\n',
    'utf8',
  );

  const manifest = {
    name: 'aster-dsh-profile',
    private: true,
    type: 'module',
    dependencies: {
      '@aster/dsh-bundle': `file:${HOST_BUNDLE_DIR.replace(/\\/g, '/')}`,
      '@aster/dsh-channels': `file:${CHANNELS_BUNDLE_DIR.replace(/\\/g, '/')}`,
    },
    dsh: {
      profile: {
        bundles: [
          '@deepseek-ai/dsh-base',
          '@deepseek-ai/dsh-web-app',
          '@aster/dsh-bundle',
          '@aster/dsh-channels',
        ],
      },
    },
  };
  fs.writeFileSync(path.join(profileDir, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(profileDir, 'cordis.patch.yml'), '[]\n', 'utf8');
  fs.symlinkSync(
    HOST_BUNDLE_DIR,
    path.join(profileDir, 'node_modules', '@aster', 'dsh-bundle'),
    process.platform === 'win32' ? 'junction' : 'dir',
  );
  fs.symlinkSync(
    CHANNELS_BUNDLE_DIR,
    path.join(profileDir, 'node_modules', '@aster', 'dsh-channels'),
    process.platform === 'win32' ? 'junction' : 'dir',
  );

  return { tempRoot, dshHome, profileDir, workspacesDir, skillsDir };
}

function checkDumpConfig(env) {
  log('Running dsh --profile aster --dump-config ...');
  const res = spawnSync(
    process.execPath,
    ['--expose-internals', DSH_BIN, '--profile', 'aster', '--dump-config'],
    {
      env,
      encoding: 'utf8',
      timeout: 30_000,
    },
  );
  if (res.status !== 0) {
    fail(`--dump-config exited with code ${res.status}:\nSTDOUT:\n${res.stdout}\nSTDERR:\n${res.stderr}`);
  }
  const yaml = require(path.join(RUNTIME_DIR, 'node_modules', 'js-yaml'));
  const jsTagType = new yaml.Type('tag:yaml.org,2002:js', {
    kind: 'scalar',
    construct: (data) => ({ __jsExpr: String(data) }),
  });
  const dshYamlSchema = yaml.DEFAULT_SCHEMA.extend([jsTagType]);
  // Strip any non-YAML diagnostic prefix lines before the top-level YAML list.
  const lines = res.stdout.split(/\r?\n/);
  const startIdx = lines.findIndex((line) => line.startsWith('- ') || line.trim() === '[]');
  if (startIdx < 0) {
    fail(`--dump-config produced unexpected output:\n${res.stdout}`);
  }
  const parsed = yaml.load(lines.slice(startIdx).join('\n'), { schema: dshYamlSchema });
  if (!Array.isArray(parsed)) {
    fail('--dump-config output did not parse to a YAML array');
  }

  const byId = new Map();
  const walk = (entries) => {
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object') continue;
      if (typeof entry.id === 'string') byId.set(entry.id, entry);
      if (Array.isArray(entry.config)) walk(entry.config);
    }
  };
  walk(parsed);

  for (const id of REQUIRED_DISABLED_IDS) {
    const row = byId.get(id);
    if (!row) {
      fail(`Expected row "${id}" missing from --dump-config (upstream row renamed or removed — update cordis.patch.yml!)`);
    }
    if (row.disabled !== true) {
      fail(`Privacy/pruning gate violation: row "${id}" has disabled=${JSON.stringify(row.disabled)} (expected true)`);
    }
  }

  for (const id of REQUIRED_ASTER_PLUGIN_IDS) {
    const row = byId.get(id);
    if (!row) {
      fail(`Expected Aster plugin row "${id}" missing from --dump-config`);
    }
    if (row.disabled === true) {
      fail(`Aster plugin row "${id}" is unexpectedly disabled`);
    }
  }

  const bot = byId.get('bot');
  if (bot.config?.telemetry !== false || bot.config?.updateCheck !== false ||
    byId.has('web-search-auto') || byId.has('web-fetch-auto')) {
    fail('DS Bot must use Aster web providers with telemetry and automatic updates disabled');
  }

  const sysPrompt = byId.get('system-prompt');
  if (!sysPrompt || sysPrompt.config?.includeHarnessIdentity !== false) {
    fail('Expected system-prompt.config.includeHarnessIdentity === false');
  }

  const presetRegistry = byId.get('agent-preset-registry');
  if (!presetRegistry || presetRegistry.config?.default !== 'aster') {
    fail(`Expected agent-preset-registry.config.default === "aster", got ${JSON.stringify(presetRegistry?.config)}`);
  }

  const asterPreset = byId.get('preset-aster');
  if (!asterPreset || asterPreset.disabled === true) {
    fail('Expected preset-aster row to be present and enabled');
  }

  const editProgress = asterPreset.config?.plugins?.find(plugin => plugin.id === 'aster-edit-progress');
  if (editProgress?.name !== '@aster/dsh-bundle/plugins/edit-progress.mjs' || editProgress.disabled === true) {
    fail('Expected edit progress protection in the active Aster agent preset');
  }

  log(`--dump-config gate passed (${REQUIRED_DISABLED_IDS.length} disabled rows verified, ${REQUIRED_ASTER_PLUGIN_IDS.length} Aster plugins verified, default preset=aster).`);
}

function httpRequest(urlString, options = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlString);
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: `${url.pathname}${url.search}`,
        method: options.method || 'GET',
        headers: options.headers || {},
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            status: res.statusCode || 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      },
    );
    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

async function checkLiveBoot(env) {
  log('Booting live DSH App-Owned Profile on 127.0.0.1:0 ...');
  const child = spawn(
    process.execPath,
    ['--expose-internals', DSH_BIN, '--profile', 'aster', '--no-open', '--host', '127.0.0.1', '--port', '0'],
    {
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );

  let stdout = '';
  let stderr = '';
  let authUrl = '';

  const readyPromise = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error(`Timed out waiting for DSH boot URL.\nSTDOUT:\n${stdout}\nSTDERR:\n${stderr}`));
    }, 30_000);

    child.stdout.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      stdout += text;
      const match = stdout.match(/dsh web:\s*(https?:\/\/\S+)/);
      if (match) {
        authUrl = match[1];
        clearTimeout(timeout);
        resolve(authUrl);
      }
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });
    child.on('exit', (code, signal) => {
      if (!authUrl) {
        clearTimeout(timeout);
        reject(new Error(`DSH exited before ready (code=${code}, signal=${signal}).\nSTDOUT:\n${stdout}\nSTDERR:\n${stderr}`));
      }
    });
  });

  try {
    const launchUrl = new URL(await readyPromise);
    const origin = launchUrl.origin;
    const token = launchUrl.searchParams.get('token');
    if (!token) {
      throw new Error(`Launch URL missing token parameter: ${launchUrl.href}`);
    }
    log(`DSH booted at ${origin}`);

    // 1. Exchange launch token for authenticated API session cookie.
    const connectRes = await httpRequest(
      `${origin}/connect?token=${encodeURIComponent(token)}&interactions=answer`,
      { method: 'GET' },
    );
    const setCookies = connectRes.headers['set-cookie'];
    if (connectRes.status < 200 || connectRes.status >= 400 || !setCookies || setCookies.length === 0) {
      throw new Error(`/connect failed: status=${connectRes.status}, body=${connectRes.body}`);
    }
    const cookieHeader = setCookies.map((c) => c.split(';')[0]).join('; ');
    log('Authenticated via /connect.');

    const callOps = async (action, payload) => {
      const res = await httpRequest(`${origin}/api/aster/ops`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: cookieHeader,
        },
        body: JSON.stringify({ action, payload }),
      });
      if (res.status !== 200) {
        throw new Error(
          `/api/aster/ops (${action}) returned HTTP ${res.status}: ${res.body}\n--- DSH STDOUT ---\n${stdout}\n--- DSH STDERR ---\n${stderr}`,
        );
      }
      return JSON.parse(res.body);
    };

    // 2. Verify unauthenticated call to /api/aster/ops is rejected (401).
    const unauthRes = await httpRequest(`${origin}/api/aster/ops`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'health' }),
    });
    if (unauthRes.status !== 401) {
      throw new Error(`Expected 401 for unauthenticated /api/aster/ops, got ${unauthRes.status}`);
    }

    // 3. Verify health reports all 8 Aster plugins ready.
    const health = await callOps('health');
    if (!health.ok) throw new Error(`health returned ok=false: ${JSON.stringify(health)}`);
    for (const key of ['modelBridge', 'webSearchBridge', 'personaScope', 'hostTools', 'toolDisclosure', 'agentDelegation', 'approvalGuard', 'opsRpc']) {
      if (health.pluginsReady?.[key] !== true) {
        throw new Error(`Plugin "${key}" not ready: ${JSON.stringify(health.pluginsReady)}`);
      }
    }
    if (health.remoteTurnEvidenceVersion !== 1) throw new Error('Missing correlated session evidence operations');
    if (health.desktopTurnStopVersion !== 1) throw new Error('Missing exact desktop stop support');
    if (health.remoteModelReceiptVersion !== 1) throw new Error('Missing durable model receipts');
    const receiptEndpoint = '$events/aster-capabilities';
    const receiptResponse = await httpRequest(`${origin}/api/${receiptEndpoint}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookieHeader },
      body: JSON.stringify({ type: 'client-request', rpcId: crypto.randomUUID(),
        method: receiptEndpoint, payload: { args: {} } }),
    });
    if (receiptResponse.status !== 200 || JSON.parse(receiptResponse.body).result?.value?.receipts !== 1) {
      throw new Error('Authenticated DSH waterfall decision receipts unavailable');
    }
    log('All 8 Aster Cordis plugins, correlated run evidence, and owner decision receipts verified.');

    // 4. Verify syncProviders hot-registers provider and exposes it via Typert session.modelCatalog.
    const syncProv = await callOps('syncProviders', {
      providers: [
        {
          id: 'aster-smoke',
          displayName: 'Aster Smoke',
          api: 'openai-completions',
          baseURL: 'http://127.0.0.1:1/v1',
          apiKey: 'smoke-test-key',
          models: [
            {
              id: 'aster-smoke-model',
              name: 'Aster Smoke Model',
              contextWindow: 128000,
              maxTokens: 4096,
              input: ['text', 'image'],
            },
          ],
        },
      ],
    });
    if (!syncProv.result?.registeredRoutes?.includes('aster-smoke')) {
      throw new Error(`syncProviders failed: ${JSON.stringify(syncProv)}`);
    }

    const catalogRes = await httpRequest(`${origin}/api/session/modelCatalog`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader,
      },
      body: JSON.stringify({
        type: 'client-request',
        rpcId: crypto.randomUUID(),
        method: 'session/modelCatalog',
        payload: { args: {} },
      }),
    });
    if (catalogRes.status !== 200) {
      throw new Error(`session.modelCatalog returned HTTP ${catalogRes.status}: ${catalogRes.body}`);
    }
    const catalogJson = JSON.parse(catalogRes.body);
    const groups = catalogJson?.result?.value?.groups || [];
    const smokeGroup = groups.find((g) => g.id === 'aster-smoke');
    if (!smokeGroup || !smokeGroup.models?.some((m) => m.id === 'aster-smoke-model')) {
      throw new Error(`Synced model not visible in session.modelCatalog: ${catalogRes.body}`);
    }
    log('syncProviders + Typert session.modelCatalog verified.');

    // The web shell and RPC connection each issue their own session cookie.
    const webAuth = await httpRequest(launchUrl.href);
    const webCookie = (webAuth.headers['set-cookie'] || []).map(c => c.split(';')[0]).join('; ');
    const webPage = await httpRequest(origin, { headers: { cookie: webCookie } });
    if (webPage.status !== 200 || !webPage.body.includes('@aster/dsh-ds-bot') ||
        !webPage.body.includes('@aster/dsh-embed-shell') || webPage.body.includes('<title>DS Bot</title>') ||
        webPage.body.includes('href="./ds-bot/manifest.webmanifest"')) {
      throw new Error('Expected DS Bot in the shared DSH web shell without replacing its branding');
    }

    const callBot = (endpoint, cookie) => httpRequest(`${origin}/api/bot`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ endpoint, payload: {} }),
    });
    const unauthorized = await callBot('telemetry-status', '');
    if (unauthorized.status !== 401) throw new Error(`Expected 401 for unauthenticated /api/bot, got ${unauthorized.status}`);
    const botResponse = await callBot('telemetry-status', cookieHeader);
    if (botResponse.status !== 200 || JSON.parse(botResponse.body).value?.envDisabled !== true) {
      throw new Error(`Expected authenticated DS Bot with telemetry disabled, got HTTP ${botResponse.status}`);
    }
    const botState = await callBot('state', cookieHeader);
    const roster = botState.status === 200 && JSON.parse(botState.body).value;
    if (!roster?.bots?.length || !Array.isArray(roster.rooms) ||
        !roster.models?.some(model => model.ref === 'aster-smoke/aster-smoke-model')) {
      throw new Error('Expected a live DS Bot roster using Aster’s synced model');
    }
    log('DS Bot web module, authentication, telemetry, team and synced models verified.');

    // 5. Verify bindSessionContext, syncSkillsPolicy, syncHostTools.
    await callOps('bindSessionContext', {
      sessionId: 'smoke-session-1',
      agentId: 'main',
      coworkSessionId: 'cw-smoke-1',
    });
    await callOps('syncSkillsPolicy', {
      disabledIds: [],
    });
    const toolsRes = await callOps('syncHostTools', {
      tools: [
        {
          name: 'aster_smoke_tool',
          description: 'Smoke test dynamic host tool',
          inputSchema: {
            type: 'object',
            properties: {
              ping: { type: 'string', description: 'Ping text' },
            },
            required: ['ping'],
          },
        },
      ],
    });
    if (!toolsRes.result?.dynamicTools?.includes('aster_smoke_tool')) {
      throw new Error(`syncHostTools failed: ${JSON.stringify(toolsRes)}`);
    }
    const agentsRes = await callOps('syncAgents', {
      agents: [
        {
          id: 'main',
          name: '主 Agent',
          description: '默认助手',
          enabled: true,
          allowedSkillIds: null,
          collaborationMode: 'all',
          allowAgentIds: [],
        },
        {
          id: 'blog-publisher',
          name: '博客自动发布',
          description: '发布 Markdown 到博客仓库',
          enabled: true,
          allowedSkillIds: ['hugo-publish'],
          collaborationMode: 'all',
          allowAgentIds: [],
        },
      ],
    });
    if (agentsRes.result?.agentsCount !== 2) {
      throw new Error(`syncAgents failed: ${JSON.stringify(agentsRes)}`);
    }
    const bindingsRes = await callOps('syncSubagentBindings', {
      replace: true,
      bindings: [
        {
          childSessionId: 'smoke-child-1',
          parentDshSessionId: 'smoke-session-1',
          rootCoworkSessionId: 'cw-smoke-1',
          targetAgentId: 'blog-publisher',
        },
      ],
    });
    if (bindingsRes.result?.syncedCount !== 1) {
      throw new Error(`syncSubagentBindings failed: ${JSON.stringify(bindingsRes)}`);
    }
    log('bindSessionContext + syncSkillsPolicy + syncHostTools + syncAgents + syncSubagentBindings verified.');

    // 6. Verify @aster/dsh-channels exposes exactly the retained platforms.
    const chRes = await httpRequest(`${origin}/api/aster/channels`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader,
      },
      body: JSON.stringify({ action: 'listStatus' }),
    });
    if (chRes.status !== 200) {
      throw new Error(`/api/aster/channels returned HTTP ${chRes.status}: ${chRes.body}`);
    }
    const chJson = JSON.parse(chRes.body);
    const platforms = chJson?.result?.supportedPlatforms || [];
    const expectedPlatforms = ['feishu', 'weixin', 'dingtalk', 'wecom', 'qq', 'telegram', 'discord', 'popo'];
    if (JSON.stringify(platforms) !== JSON.stringify(expectedPlatforms)) {
      throw new Error(`Unexpected IM channels list: ${JSON.stringify(platforms)}`);
    }
    log('@aster/dsh-channels verified (' + platforms.length + ' supported platforms).');
  } finally {
    child.kill('SIGTERM');
    await new Promise((resolve) => {
      const killTimer = setTimeout(() => {
        child.kill('SIGKILL');
        resolve();
      }, 5_000);
      child.once('exit', () => {
        clearTimeout(killTimer);
        resolve();
      });
    });
  }
}

async function main() {
  checkRuntimePackages();
  prepareDsBot();
  const { tempRoot, dshHome, workspacesDir, skillsDir } = createTempProfile();
  const env = {
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^ds_bot_/i.test(key))),
    DSH_HOME: dshHome,
    DSH_TELEMETRY_DISABLED: '1',
    DS_BOT_TELEMETRY_DISABLED: '1',
    ASTER_WORKSPACES_DIR: workspacesDir,
    ASTER_SKILLS_DIR: skillsDir,
    ASTER_DSH_INSTANCE_ID: 'upgrade-check-smoke',
  };
  try {
    checkDumpConfig(env);
    await checkLiveBoot(env);
    log('ALL CHECKS PASSED.');
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

main().catch((error) => {
  fail(error instanceof Error ? error.stack || error.message : String(error));
});
