'use strict';

const fs = require('node:fs');
const path = require('node:path');

// Scope these rules to the package layouts audited for this DSH release.
// A runtime upgrade falls back to the regular desktop copy until reviewed.
const DSH_VERSION = '0.2.2-rc.5';
const sdkVersions = new Map([
  ['openai', '7.59.0'],
  ['@anthropic-ai/sdk', '0.129.0'],
  ['zod', '4.6.6'],
]);

function createDshRuntimeFilter(root, includeRuntime) {
  const metadata = path.join(root, 'runtime-build-info.json');
  const lock = path.join(root, 'package-lock.json');
  if (!fs.existsSync(metadata) || !fs.existsSync(lock)) return includeRuntime;
  const { dshVersion, platform, arch } = JSON.parse(fs.readFileSync(metadata, 'utf8'));
  if (dshVersion !== DSH_VERSION) return includeRuntime;

  const { packages } = JSON.parse(fs.readFileSync(lock, 'utf8'));
  const sourcePackages = new Set();
  for (const [directory, info] of Object.entries(packages)) {
    if (!directory.startsWith('node_modules/')) continue;
    const name = directory.slice('node_modules/'.length);
    // dsh-sandbox-local can resolve the Windows ACL runner directly from src.
    if (name === '@deepseek-ai/dsh-sandbox-windows-acl') continue;
    const plugin = /^@deepseek-ai\/dsh-[^/]+$/.test(name);
    const version = plugin ? DSH_VERSION : sdkVersions.get(name);
    if (!version || info.version !== version) continue;
    const entry = path.join(root, directory, plugin ? 'lib/index.js' : 'index.js');
    if (fs.existsSync(entry)) sourcePackages.add(directory);
  }

  // Both loaders select an exact platform-architecture directory. Keep all
  // files for the target, including the signed macOS helper's bundle contents.
  const exclude = new Set();
  const target = platform + '-' + arch;
  function omitOtherBuilds(name, version, folder, builds) {
    const directory = 'node_modules/@deepseek-ai/' + name;
    if (packages[directory]?.version !== version || !builds.includes(target)) return;
    for (const build of builds) {
      if (build !== target) exclude.add(directory + '/' + folder + '/' + build);
    }
  }
  omitOtherBuilds('dsh-experimental-cua-macos', DSH_VERSION, 'native/bin', ['darwin-arm64', 'darwin-x64']);
  omitOtherBuilds('libreoffice-kit', '0.2.3', 'frame-forwarding/prebuilds',
    ['darwin-arm64', 'darwin-x64', 'win32-arm64', 'win32-x64']);

  return file => {
    if (!includeRuntime(file)) return false;
    const relative = path.relative(root, file).split(path.sep).join('/');
    if (exclude.has(relative)) return false;
    const src = relative.indexOf('/src/');
    return src < 0 || !/\.tsx?$/.test(relative) || !sourcePackages.has(relative.slice(0, src));
  };
}

module.exports = { createDshRuntimeFilter };
