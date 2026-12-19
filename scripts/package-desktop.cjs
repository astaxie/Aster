'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const plist = require('plist');
const { verifyRemoteWorkers } = require('./build-remote-workers.cjs');
const { PackagingEnv, readBuildEnv } = require('./build-env.cjs');
const { readBuildKeyfrom } = require('./build-keyfrom.cjs');
const { compactDsBot } = require('./compact-ds-bot.cjs');
const { createDshRuntimeFilter } = require('./dsh-runtime-payload.cjs');
const { prepareMacSkills, verifyPackagedMacSkills } = require('./skill-mac-dependencies.cjs');
const { copySkills } = require('./skill-payload.cjs');
const { version, dsh } = require('../package.json');
const info = require('./mac-info.json');

const project = path.resolve(__dirname, '..');
const release = path.resolve(readBuildEnv(PackagingEnv.OutputDir) || path.join(project, 'release'));
const { platform, arch } = process;
const mac = platform === 'darwin';
const win = platform === 'win32';
const target = `${mac ? 'mac' : win ? 'win' : 'linux'}-${arch}`;
if (require.main === module && process.argv[2] === '--check-target') {
  const expected = process.argv[3];
  if (expected !== target && !(expected === 'linux' && platform === 'linux')) {
    throw new Error(`Expected a ${expected} build host, found ${platform}-${arch}`);
  }
  process.exit(0);
}
const output = path.join(release, win ? 'win-unpacked' : target);
const suffix = win ? '.exe' : '';
const node = `node${suffix}`;

function layout(directory) {
  const bundle = mac ? path.join(directory, `${info.CFBundleName}.app`) : directory;
  return {
    bundle,
    executable: path.join(bundle, mac ? 'Contents/MacOS' : '', mac || win ? `${info.CFBundleExecutable}${suffix}` : 'aster'),
    resources: path.join(bundle, mac ? 'Contents/Resources' : 'resources'),
  };
}

function includeRuntime(file) {
  const name = path.basename(file);
  // node-gyp records the original checkout and toolchain paths in these build files.
  if ((name === 'Makefile' || name === 'config.gypi') && path.basename(path.dirname(file)) === 'build') return false;
  return !['.bin', '.git', '.env', '.venv', '__tests__'].includes(name)
    && !name.startsWith('.env.') && !/\.(?:map|d\.[cm]?ts)$|\.(?:test|spec)\.[jt]s$/.test(name);
}

function copy(source, destination, filter = includeRuntime) {
  fs.cpSync(source, destination, { recursive: true, verbatimSymlinks: true, filter });
}

// These addons ship their build inputs and binaries for multiple OS/CPU pairs.
// Scope filtering to their own package roots, never npm, plugins or the DSH tree.
const nativeAddons = new Set(['better-sqlite3', 'bufferutil', 'selection-hook', 'utf-8-validate']);

function includeNativeAddon(directory, file) {
  if (!includeRuntime(file)) return false;
  const [folder, entry] = path.relative(directory, file).split(path.sep);
  if (folder === 'src' || folder === 'deps') {
    return !/\.(?:c|cc|cpp|h|hh|hpp|mm)$/.test(file);
  }
  if (folder !== 'prebuilds' || !entry) return true;

  // SQLite uses <target>.node, node-gyp-build uses <target>/ and supports
  // multi-arch directories. Keep both Linux libc variants and local builds.
  const match = /^(darwin|win32|linux|linuxmusl)-([\w+]+)(?:\.node)?$/.exec(entry);
  if (!match) return true;
  const osName = match[1] === 'linuxmusl' ? 'linux' : match[1];
  return osName === platform && match[2].split('+').includes(arch);
}

// npm's lockfile marks every installed production dependency, including the
// platform-specific N-API packages and npm's nested CLI dependencies.
function copyProductionDependencies(root, resources) {
  const { packages } = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  for (const [relative, info] of Object.entries(packages)) {
    if (!relative.startsWith('node_modules/') || info.dev) continue;
    if (relative.includes('/node_modules/')) continue;
    const directory = path.join(root, relative);
    if (!fs.existsSync(directory) && (info.optional || info.devOptional)) continue;
    const filter = nativeAddons.has(relative.slice('node_modules/'.length))
      ? file => includeNativeAddon(directory, file)
      : includeRuntime;
    copy(directory, path.join(resources, relative), filter);
  }
}

// Vite bundles these packages for both renderers. The HTML preview server
// also serves the self-contained PowerPoint browser script directly.
const pptxPreviewScript = 'node_modules/pptx-preview/dist/pptx-preview.umd.js';

function copyRendererResources(root, resources) {
  for (const file of [pptxPreviewScript, 'node_modules/pptx-preview/package.json']) {
    copy(path.join(root, file), path.join(resources, file));
  }

  // Retain the license files that used to travel with the npm dependency tree.
  const visited = new Set();
  function copyNotices(name, parent) {
    let directory = parent;
    while (!fs.existsSync(path.join(directory, 'node_modules', name, 'package.json'))) {
      if (directory === root) throw new Error('Missing renderer dependency: ' + name);
      directory = path.dirname(directory);
    }
    const source = path.join(directory, 'node_modules', name);
    if (visited.has(source)) return;
    visited.add(source);
    const manifest = JSON.parse(fs.readFileSync(path.join(source, 'package.json'), 'utf8'));
    for (const file of fs.readdirSync(source)) {
      if (/^(?:licen[cs]es?|notice|copyrightnotice|copying)(?:\.|$)/i.test(file)
          || (manifest.name === 'isarray' && file === 'README.md')) {
        copy(path.join(source, file), path.join(resources, 'licenses/renderer', manifest.name, manifest.version, file));
      }
    }
    for (const dependency of Object.keys(manifest.dependencies || {})) copyNotices(dependency, source);
  }
  for (const name of ['react', 'react-dom', 'pptx-preview']) copyNotices(name, root);
}

function verifyPayload(resources) {
  const desktop = path.join(resources, 'dist-desktop');
  verifyRemoteWorkers(desktop);
  for (const name of ['LICENSE', 'NOTICE', 'dist/index.html', 'resources/desktop-entry.cjs', 'dist-desktop/main.js', 'dist-desktop/preload.js',
    'resources/marketplace/experts.json', 'resources/marketplace/kits.json', 'resources/marketplace/skills.json', 'resources/marketplace/connectors.json',
    'resources/marketplace/teams.json', 'dist-desktop/appleAppsServer.js',
    'dist-desktop/wordPanelPreload.js', 'dsh-runtime/lib/bin.js', 'dsh-runtime/package-manager/pnpm/package.json',
    'dsh-bundles/aster-host/cordis.patch.yml', 'dsh-bundles/aster-channels/package.json',
    'dsh-bundles/aster-host/plugins/ds-bot/host.mjs', 'dsh-bundles/aster-host/plugins/ds-bot/package.json',
    'dsh-bundles/aster-host/plugins/ds-bot/dist/client.js', 'dsh-bundles/aster-host/plugins/ds-bot/LICENSE',
    'dsh-bundles/aster-host/plugins/ds-bot/NOTICE',
    'dsh-bundles/aster-host/plugins/ds-bot/node_modules/ds-bot/plugin.js',
    'dsh-bundles/aster-host/plugins/ds-bot/node_modules/ds-bot/index.js',
    'node_modules/npm/bin/npm-cli.js', pptxPreviewScript, node]) {
    const file = path.join(resources, name);
    if (!fs.statSync(file, { throwIfNoEntry: false })?.size) throw new Error(`Missing desktop resource: ${file}`);
  }
  const metadata = JSON.parse(fs.readFileSync(path.join(resources, 'dsh-runtime/runtime-build-info.json'), 'utf8'));
  if (metadata.target !== target || metadata.dshVersion !== dsh.version) throw new Error('DSH host platform or version mismatch');
  execFileSync(path.join(resources, node), ['-e', `
    const path = require('node:path');
    for (const name of ['better-sqlite3', '@napi-rs/canvas', '@napi-rs/clipboard', '@napi-rs/keyring', 'koffi']) {
      const addon = require(path.resolve('node_modules', name));
      if (name === 'better-sqlite3') new addon(':memory:').close();
    }
    const { EnvHttpProxyAgent } = require(path.resolve('node_modules/undici'));
    const { load } = require(path.resolve('node_modules/cheerio'));
    if (typeof EnvHttpProxyAgent !== 'function' || typeof load !== 'function') {
      throw new Error('Missing on-demand desktop dependencies');
    }
    import('./dist-desktop/lark-sdk.cjs').then(({ Client, AppType, Domain }) => {
      if (typeof Client !== 'function' || AppType?.SelfBuild == null || Domain?.Feishu == null || Domain?.Lark == null) {
        throw new Error('Missing Feishu SDK exports');
      }
    });
  `], { cwd: resources, stdio: 'inherit' });
}

function writeMacBundle(bundle, resources) {
  const settings = { ...info, CFBundleVersion: version, CFBundleShortVersionString: version };
  fs.writeFileSync(path.join(bundle, 'Contents', 'Info.plist'), plist.build(settings));
  copy(path.join(project, 'build/icons/mac/icon.icns'), path.join(resources, 'icon.icns'));
  copy(path.join(project, 'scripts/support/remote-identity/after-profile-removal.sh'), path.join(resources, 'support/after-profile-removal.sh'));
  copy(path.join(project, 'resources/computer-use'), path.join(resources, 'computer-use'));
}

function stageNode(resources) {
  const staged = path.join(resources, node);
  copy(process.execPath, staged);
  if (!mac) return;

  // Keep global symbols for native addons. Stripping invalidates the Mach-O
  // signature, so sign the staged executable before running payload checks.
  execFileSync('xcrun', ['strip', '-x', staged], { stdio: 'inherit' });
  const identity = process.env.CSC_NAME || '-';
  const options = identity === '-' ? [] : [
    '--timestamp', '--options', 'runtime', '--entitlements', path.join(project, 'build/entitlements.mac.plist'),
  ];
  execFileSync('codesign', ['--force', '--sign', identity, ...options, staged], { stdio: 'inherit' });
}

function signMacBundle(bundle) {
  const { configureMacWebAuthnEntitlements, verifyMacWebAuthnEntitlements } = require('./mac-webauthn-entitlements.cjs');
  const signing = { appId: info.CFBundleIdentifier, mac: { entitlements: path.join(project, 'build/entitlements.mac.plist') } };
  const identity = process.env.CSC_NAME || '-';
  if (identity !== '-') configureMacWebAuthnEntitlements(signing, process.env);
  if (signing.mac.provisioningProfile) copy(signing.mac.provisioningProfile, path.join(bundle, 'Contents/embedded.provisionprofile'));
  const options = identity === '-' ? [] : ['--timestamp', '--options', 'runtime'];
  execFileSync('codesign', ['--force', '--deep', '--sign', identity, ...options, '--entitlements', signing.mac.entitlements, bundle], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--strict', '--deep', bundle], { stdio: 'inherit' });
  if (identity === '-') return;
  verifyMacWebAuthnEntitlements(bundle);
  const profile = readBuildEnv('ASTER_NOTARY_PROFILE');
  if (!profile) return;
  const archive = path.join(path.dirname(bundle), 'notarization.zip');
  try {
    execFileSync('ditto', ['-c', '-k', '--keepParent', bundle, archive]);
    execFileSync('xcrun', ['notarytool', 'submit', archive, '--keychain-profile', profile, '--wait'], { stdio: 'inherit' });
    execFileSync('xcrun', ['stapler', 'staple', bundle], { stdio: 'inherit' });
  } finally {
    fs.rmSync(archive, { force: true });
  }
}

async function packageDesktop() {
  const native = path.join(project, 'native/target/release', `aster${suffix}`);
  fs.accessSync(native, fs.constants.X_OK);
  if (win) {
    for (const name of ['build-selection-hook.cjs', 'setup-python-runtime.js']) {
      execFileSync(process.execPath, [path.join(__dirname, name)], { stdio: 'inherit' });
    }
  }
  fs.mkdirSync(release, { recursive: true });
  const stage = fs.mkdtempSync(path.join(release, `.${target}-`));
  const { bundle, executable, resources } = layout(stage);
  try {
    fs.mkdirSync(resources, { recursive: true });
    copy(native, executable);
    stageNode(resources);
    for (const name of ['package.json', 'LICENSE', 'NOTICE', 'dist', 'resources/desktop-entry.cjs', 'resources/SYSTEM_PROMPT.md',
      'resources/error.html', 'resources/marketplace', 'dsh-bundles']) copy(path.join(project, name), path.join(resources, name));
    for (const file of fs.readdirSync(path.join(project, 'dist-desktop'), { withFileTypes: true })) {
      if (file.isFile()) copy(path.join(file.parentPath, file.name), path.join(resources, 'dist-desktop', file.name));
    }
    for (const [from, to] of [
      ['.keyfrom-build', 'keyfrom'], ['resources/word-licenses', 'licenses/word'], ['resources/sheet-licenses', 'licenses/sheet'],
      ['resources/tray', 'tray'], ['resources/skin-pack', 'skin-pack'], ['build/icons/png/512x512.png', 'app-icon/512x512.png'],
    ]) copy(path.join(project, from), path.join(resources, to));
    const runtime = fs.realpathSync(path.join(project, 'vendor/dsh-runtime/current'));
    copy(runtime, path.join(resources, 'dsh-runtime'), createDshRuntimeFilter(runtime, includeRuntime));
    copyProductionDependencies(project, resources);
    compactDsBot(resources);
    copyRendererResources(project, resources);
    const context = { arch, platform, appOutDir: stage, projectDir: project };
    const skills = mac ? prepareMacSkills(context) : path.join(project, 'SKILLs');
    copySkills(skills, path.join(resources, 'SKILLs'));
    if (mac) {
      verifyPackagedMacSkills(context);
      writeMacBundle(bundle, resources);
    }
    if (win) {
      for (const name of ['connector-cli', 'python-win', 'mingit']) {
        const source = path.join(project, 'resources', name);
        if (name !== 'mingit' || fs.existsSync(source)) copy(source, path.join(resources, name));
      }
      await require('./win-sign.cjs').signFile(executable);
    }
    verifyPayload(resources);
    if (mac) signMacBundle(bundle);
    const previous = `${stage}-previous`;
    if (fs.existsSync(output)) fs.renameSync(output, previous);
    try { fs.renameSync(stage, output); }
    catch (error) {
      if (fs.existsSync(previous)) fs.renameSync(previous, output);
      throw error;
    }
    fs.rmSync(previous, { recursive: true, force: true });
    console.log(`[GPUI] Packaged ${layout(output).bundle}`);
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}

async function archive() {
  const { bundle, resources } = layout(output);
  verifyPayload(resources);
  if (win) return require('./windows-installer.cjs').buildInstaller(output, release, process.argv.includes('--web-stub'));
  const base = path.join(release, `${info.CFBundleName}-${platform}-${arch}-${version}-${readBuildKeyfrom()}`);
  if (mac) {
    const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'aster-dmg-'));
    try {
      fs.symlinkSync('/Applications', path.join(staging, 'Applications'));
      execFileSync('ditto', [bundle, path.join(staging, path.basename(bundle))]);
      execFileSync('hdiutil', ['create', '-ov', '-format', 'UDZO', '-volname', info.CFBundleName,
        '-srcfolder', staging, `${base}.dmg`], { stdio: 'inherit' });
    } finally {
      fs.rmSync(staging, { recursive: true, force: true });
    }
  } else {
    execFileSync('tar', ['-czf', `${base}.tar.gz`, '-C', release, target], { stdio: 'inherit' });
  }
}

module.exports = { layout, copyProductionDependencies, includeRuntime, verifyPayload, signMacBundle };
if (require.main === module) {
  const build = process.argv.includes('--archive') || process.argv.includes('--web-stub') ? archive : packageDesktop;
  build().catch(error => { console.error('[GPUI] Packaging failed', error); process.exitCode = 1; });
}
