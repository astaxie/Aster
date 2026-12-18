// Persistent, local-only Playwright test driver; JSON lines on stdin execute acceptance steps.
// Uses a headless renderer. Never sends OS keyboard or mouse input.
const { launchDesktop } = require('./desktop-launcher.cjs');
const fs = require('node:fs/promises');
const path = require('node:path');
const readline = require('node:readline');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
const evidence = path.resolve(process.env.IMAGE_EDITING_EVIDENCE_DIR || 'D:/project/aster-server/build/image-editing-acceptance');
const rendererUrl = process.env.IMAGE_EDITING_RENDERER_URL || 'http://localhost:5191';
if (process.env.IMAGE_EDITING_DATABASE_TEST !== 'true') throw new Error('Explicit test opt-in required');
process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY = '1';
let runningApp;
(async () => {
  const errors = [];
  const profile = path.resolve(process.env.IMAGE_EDITING_DESKTOP_PROFILE || path.join(evidence, 'desktop-profile'));
  const app = await launchDesktop({ root, profile, rendererUrl, errors });
  runningApp = app;
  const page = app.page;
  page.setDefaultTimeout(15000);
  const shot = name => page.screenshot({ path: path.join(evidence, `${name}.png`) });
  const record = async (name, details) => {
    await fs.appendFile(path.join(evidence, 'ui-steps.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), name, details })}\n`);
  };
  console.log(JSON.stringify({ ready: true, pid: app.process().pid }));
  const input = readline.createInterface({ input: process.stdin });
  for await (const line of input) {
    try {
      const { code } = JSON.parse(line);
      const fn = new (Object.getPrototypeOf(async function(){}).constructor)('page', 'app', 'fs', 'path', 'evidence', 'shot', 'record', 'errors', 'assert', code);
      const result = await fn(page, app, fs, path, evidence, shot, record, errors, assert);
      console.log(JSON.stringify({ success: true, result: result ?? null }));
    } catch (error) { console.log(JSON.stringify({ success: false, error: error.stack })); }
  }
  await app.close();
})().catch(async error => { console.error(error); await runningApp?.close(); process.exitCode = 1; });
