'use strict';

const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { version } = require('../package.json');
const { signFile } = require('./win-sign.cjs');

function webUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.search || url.hash || url.username || url.password || /['"$`\s]/.test(value)) {
    throw new Error('Expected a permanent HTTPS package URL');
  }
  return url.href;
}

function setupName(template) {
  return template.replace('${arch}', process.arch).replace('${version}', version).replace('${ext}', 'exe');
}

async function buildInstaller(directory, release, stubOnly) {
  const config = require('./windows-build-config.cjs');
  const nsis = path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'NSIS', 'makensis.exe');
  const compiler = fs.existsSync(nsis) ? nsis : 'makensis.exe';
  const options = ['/V2', `/DVERSION=${version}`];
  if (setupName(config.nsis.artifactName).endsWith('-silent.exe')) options.push('/DSILENT_ON_DOUBLE_CLICK');
  const vitest = path.join(path.dirname(require.resolve('vitest/package.json')), 'vitest.mjs');
  execFileSync(process.execPath, [vitest, 'run', 'tests/windowsInstallerContract.test.ts',
    'tests/windowsUninstallAnalytics.test.ts', 'tests/remoteIdentityCleanup.test.ts'], { stdio: 'inherit' });
  const output = path.join(release, setupName(config.nsis.artifactName));
  if (!stubOnly) {
    execFileSync(compiler, [...options, `/DOUTPUT=${output}`, `/DPAYLOAD=${directory}`,
      path.join(__dirname, 'nsis-installer.nsh')], { stdio: 'inherit' });
    await signFile(output);
  }
  if (!config.nsisWeb) return;
  const web = path.join(release, 'nsis-web');
  fs.mkdirSync(web, { recursive: true });
  const archive = path.join(web, `aster-${version}-x64.nsis.7z`);
  const stub = path.join(web, setupName(config.nsisWeb.artifactName));
  const { path7za } = require('7zip-bin');
  if (!stubOnly) {
    fs.rmSync(archive, { force: true });
    execFileSync(path7za, ['a', '-mx=0', archive, path.basename(output)], { cwd: release, stdio: 'inherit' });
  }
  const digest = createHash('sha256');
  for await (const data of fs.createReadStream(archive)) digest.update(data);
  execFileSync(compiler, [...options, `/DOUTPUT=${stub}`, `/DURL=${webUrl(config.nsisWeb.appPackageUrl)}`,
    `/DHASH=${digest.digest('hex')}`, `/DSETUP=${path.basename(output)}`, `/DSEVENZIP=${path7za}`,
    path.join(__dirname, 'nsis-web.nsi')], { stdio: 'inherit' });
  await signFile(stub);
}

module.exports = { buildInstaller, webUrl, setupName };
