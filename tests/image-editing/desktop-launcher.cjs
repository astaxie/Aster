// Run the actual Node service and preload against a headless test renderer.
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const readline = require('node:readline');
const { chromium } = require('playwright-core');

async function launchDesktop({ root, profile, rendererUrl, errors }) {
  if (process.env.IMAGE_EDITING_DATABASE_TEST !== 'true') throw new Error('Explicit test opt-in required');
  const target = new URL(rendererUrl);
  if (target.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname)) {
    throw new Error('A loopback development renderer is required');
  }
  await fs.mkdir(profile, { recursive: true });
  const preload = await fs.readFile(path.join(root, 'dist-desktop/preload.js'), 'utf8');
  const browser = await chromium.launch({ executablePath: process.env.IMAGE_EDITING_CHROMIUM_PATH });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on('pageerror', error => errors.push(error.message));
  const service = spawn(process.execPath, [path.join(root, 'resources/desktop-entry.cjs')], {
    cwd: root, windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'],
    env: {
      ...process.env, NODE_ENV: 'development', GPUI_START_URL: target.href,
      ASTER_ROOT: root, ASTER_PACKAGED: '0', ASTER_EXECUTABLE: __filename,
      ASTER_DEV_USER_DATA_DIR: profile, ASTER_SERVER_BASE_URL: 'http://127.0.0.1:18919',
    },
  });
  const ready = Promise.withResolvers();
  const deadline = setTimeout(() => ready.reject(new Error('Main desktop view timed out')), 60000);
  service.once('error', ready.reject);
  const closed = new Promise(resolve => service.once('close', code => {
    ready.reject(new Error(`Desktop service exited with code ${code}`));
    resolve();
  }));
  async function close() {
    service.stdin.end();
    const stop = setTimeout(() => service.kill(), 5000);
    await closed;
    clearTimeout(stop);
    await browser.close();
  }
  const send = message => {
    if (service.stdin.writable) service.stdin.write(`${JSON.stringify(message)}\n`);
  };
  let mainId;
  async function receive(message) {
    const { id, type, request } = message;
    if (type === 'open' && path.basename(message.preload || '') === 'preload.js' && new URL(message.url).href === target.href) {
      mainId = id;
      await page.goto(target.href);
      send({ type: 'event', id, event: 'did-finish-load', url: message.url, navigation: message.navigation });
      ready.resolve();
    } else if (id === mainId && (type === 'deliver' || type === 'reply')) {
      await page.evaluate(data => window.__asterReceive(data), message);
    } else if (id === mainId && type === 'eval') {
      send({ type: 'result', request, value: await page.evaluate(message.script) });
    } else if (id === mainId && type === 'capture') {
      send({ type: 'result', request, value: (await page.screenshot({ clip: message.rect })).toString('base64') });
    } else if (request !== undefined) {
      send({ type: 'result', request, error: `Native operation unavailable in headless acceptance: ${type}` });
    }
  }
  try {
    await page.exposeBinding('postDesktopMessage', ({ frame }, payload) => {
      if (frame !== page.mainFrame() || frame.url().split('#')[0] !== target.href || !payload.channel) return;
      send({ type: 'ipc', id: mainId, channel: payload.channel, args: payload.args, call: payload.call });
    });
    await page.addInitScript({ content: `(() => {
      if (window !== top || location.href.split('#')[0] !== ${JSON.stringify(target.href)}) return;
      const postToHost = window.postDesktopMessage;
      const listenToHost = callback => Object.defineProperty(window, '__asterReceive', { value: callback });
      ${preload}
    })();` });
    const lines = readline.createInterface({ input: service.stdout, crlfDelay: Infinity });
    lines.on('line', line => {
      const message = JSON.parse(line);
      receive(message).catch(error => {
        if (message.request !== undefined) send({ type: 'result', request: message.request, error: error.message });
        errors.push(error.message);
        if (message.type === 'open') ready.reject(error);
      });
    });
    await ready.promise;
    return { page, process: () => service, windows: () => [page], close };
  } catch (error) {
    await close();
    throw error;
  } finally {
    clearTimeout(deadline);
  }
}

module.exports = { launchDesktop };
