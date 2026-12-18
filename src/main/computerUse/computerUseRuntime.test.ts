import { afterEach, describe, expect, test, vi } from 'vitest';

vi.mock('@desktop', () => ({
  app: {
    getAppPath: vi.fn(() => process.cwd()),
    getPath: vi.fn(() => ''),
  },
  session: {
    defaultSession: {
      fetch: vi.fn(),
    },
  },
}));

import {
  ComputerUseRuntimeArch,
  ComputerUseRuntimePlatform,
  ComputerUseRuntimes,
  ComputerUseRuntimeStatus,
  ComputerUseRuntimeTarget,
  getCurrentComputerUseRuntimeDescriptor,
  inspectComputerUseRuntime,
  installComputerUseRuntime,
} from './computerUseRuntime';

const originalPlatform = process.platform;
const originalArch = process.arch;

const systemVersionCommand = vi.hoisted(() => vi.fn(() => ''));
vi.mock('child_process', async importOriginal => ({
  ...await importOriginal<typeof import('child_process')>(),
  execFileSync: systemVersionCommand,
}));

function setHost(platform: string, arch: string, systemVersion?: string): void {
  Object.defineProperty(process, 'platform', { value: platform });
  Object.defineProperty(process, 'arch', { value: arch });
  systemVersionCommand.mockReturnValue(systemVersion ?? '');
}

afterEach(() => {
  Object.defineProperty(process, 'platform', { value: originalPlatform });
  Object.defineProperty(process, 'arch', { value: originalArch });
  systemVersionCommand.mockReset();
});

describe('getCurrentComputerUseRuntimeDescriptor', () => {
  test('selects the Intel runtime on macOS x64', () => {
    setHost(ComputerUseRuntimePlatform.MacOS, ComputerUseRuntimeArch.X64, '13.0.0');

    expect(getCurrentComputerUseRuntimeDescriptor()).toBe(ComputerUseRuntimes[ComputerUseRuntimeTarget.MacX64]);
  });

  test('selects the Apple silicon runtime on macOS arm64', () => {
    setHost(ComputerUseRuntimePlatform.MacOS, ComputerUseRuntimeArch.Arm64, '26.0.1');

    expect(getCurrentComputerUseRuntimeDescriptor()).toBe(ComputerUseRuntimes[ComputerUseRuntimeTarget.MacArm64]);
  });

  test.each([ComputerUseRuntimeArch.Arm64, ComputerUseRuntimeArch.X64])(
    'offers no %s macOS runtime below the helper deployment target',
    (arch) => {
      setHost(ComputerUseRuntimePlatform.MacOS, arch, '12.7.6');

      expect(getCurrentComputerUseRuntimeDescriptor()).toBeNull();
      expect(inspectComputerUseRuntime().status).toBe(ComputerUseRuntimeStatus.Unsupported);
    },
  );

  test('keeps the macOS minimum away from the Windows runtime', () => {
    setHost(ComputerUseRuntimePlatform.Windows, ComputerUseRuntimeArch.X64, '10.0.19045');

    expect(getCurrentComputerUseRuntimeDescriptor()).toBe(ComputerUseRuntimes[ComputerUseRuntimeTarget.WindowsX64]);
  });

  test('allows the runtime when the macOS version is unavailable', () => {
    setHost(ComputerUseRuntimePlatform.MacOS, ComputerUseRuntimeArch.X64);

    expect(getCurrentComputerUseRuntimeDescriptor()).toBe(ComputerUseRuntimes[ComputerUseRuntimeTarget.MacX64]);
  });
});

describe('installComputerUseRuntime', () => {
  test('names the supported platforms when macOS is too old', async () => {
    setHost(ComputerUseRuntimePlatform.MacOS, ComputerUseRuntimeArch.X64, '12.7.6');

    await expect(installComputerUseRuntime()).resolves.toEqual({
      success: false,
      error: 'Computer Use runtime is only available on Windows x64 or macOS 13 or later.',
    });
  });
});
