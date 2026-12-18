const { spawn } = require('node:child_process');
const { createServer } = require('vite');

async function startApp() {
  const server = await createServer();
  await server.listen();
  const child = spawn('cargo', ['run', '--locked', '--manifest-path', 'native/Cargo.toml', '--', ...process.argv.slice(2)], {
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'development',
      GPUI_START_URL: server.resolvedUrls.local[0],
      ASTER_NODE: process.execPath,
    },
  });
  child.on('error', error => console.error('[GPUI]', error));
  child.on('close', async code => {
    await server.close();
    process.exitCode = code ?? 1;
  });
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => child.kill(signal));
}
startApp().catch(error => { console.error(error); process.exitCode = 1; });
