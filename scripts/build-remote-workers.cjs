'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { build } = require('esbuild');
const { RemoteWorkerFile } = require('../src/main/remote/remoteWorkerPath.ts');

const workers = Object.values(RemoteWorkerFile);

function verifyRemoteWorkers(output) {
  for (const filename of workers) {
    const file = path.join(output, filename);
    const stat = fs.statSync(file, { throwIfNoEntry: false });
    if (!stat?.isFile() || !stat.size) throw new Error(`Missing or empty desktop worker: ${file}`);
  }
}

// Keep separate CommonJS entry points so workers never run the desktop bootstrap.
async function buildRemoteWorkers(output) {
  await Promise.all(workers.map(filename => {
    const source = filename.replace(/\.js$/u, '.ts');
    return build({
      entryPoints: [path.resolve(__dirname, '../src/main/remote', source)],
      outfile: path.join(output, filename),
      bundle: true,
      platform: 'node',
      target: 'node24',
      format: 'cjs',
      sourcemap: true,
      external: ['better-sqlite3'],
    });
  }));
  verifyRemoteWorkers(output);
}

module.exports = { buildRemoteWorkers, verifyRemoteWorkers };
