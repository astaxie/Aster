'use strict';

const { BuildEnv, readBuildEnv } = require('./build-env.cjs');
const { readBuildKeyfrom } = require('./build-keyfrom.cjs');

const config = { productName: 'Aster' };

// Opt-in web installer (small NSIS stub that downloads the app package from a
// CDN at install time). Default builds are full offline installers; nothing
// changes unless ASTER_WEB_INSTALLER=1 is set explicitly.
const WEB_INSTALLER_ENV = BuildEnv.WebInstaller;
const WEB_PKG_BASE_URL_ENV = BuildEnv.WebPkgBaseUrl;
const WEB_PKG_URL_ENV = BuildEnv.WebPkgUrl;

function isTruthyBuildEnv(name) {
  const value = (readBuildEnv(name) || '').trim().toLowerCase();
  return value === '1' || value === 'true';
}

// Name of the .nsis.7z app package that NSIS produces; fixed as
// <productName>-<version>-x64.nsis.7z.
function expectedPackageFileName() {
  const version = require('../package.json').version;
  return `${config.productName.toLowerCase()}-${version}-x64.nsis.7z`;
}

// Returns the complete package download URL baked into the web installer.
function resolveWebPackageUrl(keyfrom) {
  // Mode 1: exact package URL, for upload-first flows where object storage
  // assigns a random path/name (e.g. NOS). Used verbatim; must be a permanent
  // public link.
  const fullUrl = (readBuildEnv(WEB_PKG_URL_ENV) || '').trim().replace(/\/+$/, '');
  if (fullUrl) {
    if (fullUrl.includes('?')) {
      throw new Error(
        `[WebInstaller] ${WEB_PKG_URL_ENV} must be a permanent public URL without query parameters; ` +
          'signed/expiring links cannot be baked into the installer.',
      );
    }
    return fullUrl;
  }

  // Mode 2: pre-agreed CDN directory. The keyfrom marker is baked into the app
  // package, so each channel gets its own subdirectory, and
  // the fixed package file name completes the URL.
  const raw = (readBuildEnv(WEB_PKG_BASE_URL_ENV) || '').trim().replace(/\/+$/, '');
  if (!raw) {
    throw new Error(
      `[WebInstaller] either ${WEB_PKG_URL_ENV} (exact package URL from object storage) or ` +
        `${WEB_PKG_BASE_URL_ENV} (CDN base directory, e.g. https://cdn.example.com/aster/win) ` +
        `is required when ${WEB_INSTALLER_ENV}=1.`,
    );
  }
  return `${raw}/${keyfrom}/${expectedPackageFileName()}`;
}

const keyfrom = readBuildKeyfrom();
const isChannelBuild = isTruthyBuildEnv(BuildEnv.ChannelBuild);
const silentOnDoubleClick = isChannelBuild && isTruthyBuildEnv(BuildEnv.SilentOnDoubleClick);

config.nsis = {
  artifactName: `Aster-Setup-\${arch}-\${version}-${keyfrom}${silentOnDoubleClick ? '-silent' : ''}.\${ext}`,
};

if (isTruthyBuildEnv(WEB_INSTALLER_ENV)) {
  config.nsisWeb = {
    appPackageUrl: resolveWebPackageUrl(keyfrom),
    artifactName: `Aster-WebSetup-\${arch}-\${version}-${keyfrom}${silentOnDoubleClick ? '-silent' : ''}.\${ext}`,
  };
  console.log(`[WebInstaller] nsis-web target enabled, app package url: ${config.nsisWeb.appPackageUrl}`);
}

console.log(`[Keyfrom] configured artifact keyfrom as ${keyfrom}`);
console.log(`[ChannelBuild] silentOnDoubleClick=${silentOnDoubleClick}`);

module.exports = config;
