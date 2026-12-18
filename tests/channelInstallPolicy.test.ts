import { spawnSync } from 'node:child_process';

import { describe, expect, test } from 'vitest';

const runChannelDryRun = (args: string[], env: NodeJS.ProcessEnv = {}) => (
  spawnSync(process.execPath, ['scripts/dist-win-channel.cjs', ...args, '--dry-run'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      ...env,
    },
    encoding: 'utf8',
  })
);

const runWebDryRun = (args: string[], env: NodeJS.ProcessEnv = {}) => (
  spawnSync(process.execPath, ['scripts/dist-win-web.cjs', ...args, '--dry-run'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      ...env,
    },
    encoding: 'utf8',
  })
);

const readWebArtifactName = (silentOnDoubleClick: boolean) => (
  spawnSync(
    process.execPath,
    [
      '-e',
      "const config = require('./scripts/windows-build-config.cjs'); process.stdout.write(`artifact=${config.nsisWeb.artifactName}\\n`);",
    ],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        KEYFROM: 'partner',
        ASTER_CHANNEL_BUILD: '1',
        ASTER_SILENT_ON_DOUBLE_CLICK: silentOnDoubleClick ? '1' : '0',
        ASTER_WEB_INSTALLER: '1',
        ASTER_WEB_PKG_URL: 'https://cdn.example.test/Aster.nsis.7z',
      },
      encoding: 'utf8',
    },
  )
);

const readWebBasePackageUrl = () => (
  spawnSync(
    process.execPath,
    [
      '-e',
      "const config = require('./scripts/windows-build-config.cjs'); process.stdout.write(`packageUrl=${config.nsisWeb.appPackageUrl}\\n`);",
    ],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        KEYFROM: 'partner',
        ASTER_CHANNEL_BUILD: '1',
        ASTER_SILENT_ON_DOUBLE_CLICK: '1',
        ASTER_WEB_INSTALLER: '1',
        ASTER_WEB_PKG_URL: '',
        ASTER_WEB_PKG_BASE_URL: 'https://cdn.example.test/releases',
      },
      encoding: 'utf8',
    },
  )
);

describe('channel installer build flags', () => {
  test('keeps channel builds interactive unless the silent flag is explicit', () => {
    const plain = runChannelDryRun(['--keyfrom', 'partner']);

    expect(plain.status).toBe(0);
    expect(plain.stdout).toContain('keyfrom=partner');
    expect(plain.stdout).toContain('silentOnDoubleClick=false source=default');
  });

  test('enables double-click silent install from an explicit build flag', () => {
    const silent = runChannelDryRun(['--keyfrom', 'partner', '--silent']);

    expect(silent.status).toBe(0);
    expect(silent.stdout).toContain('keyfrom=partner');
    expect(silent.stdout).toContain('silentOnDoubleClick=true source=cli');
  });

  test('does not leak inherited build env into a channel dry-run', () => {
    const inherited = runChannelDryRun(['--keyfrom', 'ci_plain_channel'], {
      ASTER_CHANNEL_BUILD: '1',
      ASTER_SILENT_ON_DOUBLE_CLICK: '1',
    });
    expect(inherited.status).toBe(0);
    expect(inherited.stdout).toContain('silentOnDoubleClick=false source=default');
    expect(inherited.stderr).toContain('ignoring inherited ASTER_CHANNEL_BUILD=1');
    expect(inherited.stderr).toContain('ignoring inherited ASTER_SILENT_ON_DOUBLE_CLICK=1');
  });
});

describe('web installer build flags', () => {
  test('builds codown web installers in one pass with the final payload URL', () => {
    const result = runWebDryRun(['--keyfrom', 'partner', '--codown', '--silent'], {
      CODOWN_PUBLIC_BASE_URL: 'https://downloads.example.test/aster',
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('mode=full-build-with-codown-url');
    expect(result.stdout).toMatch(/https:\/\/downloads\.example\.test\/aster\/partner\/aster-[^/\s]+-silent\.nsis\.7z/);
    expect(result.stdout).toContain('would execute `npm run dist:win`');
    expect(result.stdout).not.toContain('next: upload');
    expect(result.stdout).not.toContain('stub-only');
  });

  test('requires a valid codown base and rejects conflicting URL flags', () => {
    expect(runWebDryRun(['--keyfrom', 'partner', '--codown'], { CODOWN_PUBLIC_BASE_URL: '' }).status).toBe(1);
    const result = runWebDryRun(['--keyfrom', 'partner', '--codown', '--pkg-url', 'https://downloads.example.test/file.7z']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('cannot be combined');
  });

  test('keeps web installers interactive unless the silent flag is explicit', () => {
    const plain = runWebDryRun([
      '--keyfrom',
      'partner',
      '--pkg-base-url',
      'https://cdn.example.test/releases',
    ]);

    expect(plain.status).toBe(0);
    expect(plain.stdout).toContain('keyfrom=partner');
    expect(plain.stdout).toContain('silentOnDoubleClick=false source=default');
  });

  test('carries the silent flag through the two-pass web build instructions', () => {
    const silent = runWebDryRun(['--keyfrom', 'partner', '--silent']);

    expect(silent.status).toBe(0);
    expect(silent.stdout).toContain('silentOnDoubleClick=true source=cli');
    expect(silent.stdout).toContain(
      'npm run dist:win:web -- --keyfrom partner --silent --pkg-url <uploaded-url>',
    );
    expect(silent.stdout).toMatch(
      /next: upload release[\\/]nsis-web[\\/]aster-[^\s]+-x64\.nsis\.7z/,
    );
  });

  test('uses the prepackaged app for the stub-only pass', () => {
    const stubOnly = runWebDryRun([
      '--keyfrom',
      'partner',
      '--silent',
      '--pkg-url',
      'https://cdn.example.test/aster.nsis.7z',
    ]);

    expect(stubOnly.status).toBe(0);
    expect(stubOnly.stdout).toContain('mode=stub-only');
    expect(stubOnly.stdout).toMatch(
      /scripts[\\/]package-desktop\.cjs --web-stub/,
    );
  });

  test('does not leak inherited silent flags into a web build', () => {
    const inherited = runWebDryRun(
      [
        '--keyfrom',
        'ci_plain_web',
        '--pkg-base-url',
        'https://cdn.example.test/releases',
      ],
      {
        ASTER_CHANNEL_BUILD: '1',
        ASTER_SILENT_ON_DOUBLE_CLICK: '1',
      },
    );

    expect(inherited.status).toBe(0);
    expect(inherited.stdout).toContain('silentOnDoubleClick=false source=default');
    expect(inherited.stderr).toContain('ignoring inherited ASTER_CHANNEL_BUILD=1');
    expect(inherited.stderr).toContain(
      'ignoring inherited ASTER_SILENT_ON_DOUBLE_CLICK=1',
    );
  });

  test('marks only double-click-silent web artifacts in their filename', () => {
    const plain = readWebArtifactName(false);
    const silent = readWebArtifactName(true);

    expect(plain.status).toBe(0);
    expect(plain.stdout).toContain(
      'artifact=Aster-WebSetup-${arch}-${version}-partner.${ext}',
    );
    expect(silent.status).toBe(0);
    expect(silent.stdout).toContain(
      'artifact=Aster-WebSetup-${arch}-${version}-partner-silent.${ext}',
    );
  });

  test('uses the actual lowercase NSIS package name for base URLs', () => {
    const probe = readWebBasePackageUrl();

    expect(probe.status).toBe(0);
    expect(probe.stdout).toMatch(
      /packageUrl=https:\/\/cdn\.example\.test\/releases\/partner\/aster-[^/\s]+-x64\.nsis\.7z/,
    );
  });
});
