'use strict';

// Environment variable names shared by the channel build entry points,
// windows-build-config.cjs, and NSIS compile-time guards.

const BuildEnv = {
  ChannelBuild: 'ASTER_CHANNEL_BUILD',
  Keyfrom: 'KEYFROM',
  SilentOnDoubleClick: 'ASTER_SILENT_ON_DOUBLE_CLICK',
  ReuseWebPackage: 'ASTER_REUSE_NSIS_WEB_PACKAGE',
  WebInstaller: 'ASTER_WEB_INSTALLER',
  WebPkgUrl: 'ASTER_WEB_PKG_URL',
  WebPkgBaseUrl: 'ASTER_WEB_PKG_BASE_URL',
};

function readBuildEnv(name) {
  return process.env[name];
}

// Every variable a channel build must control itself; the build entry points
// scrub these from the inherited shell environment so leftovers from earlier
// commands can never leak into a build.
const CHANNEL_SCOPED_ENV_VARS = Object.values(BuildEnv);

// Shared by the outer release wrapper and nested build processes. Unlike
// channel flags, the isolated output directory must survive channel scoping.
const PackagingEnv = { OutputDir: 'ASTER_BUILD_OUTPUT_DIR' };

module.exports = {
  BuildEnv,
  CHANNEL_SCOPED_ENV_VARS,
  PackagingEnv,
  readBuildEnv,
};
