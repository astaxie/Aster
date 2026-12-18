import { vi } from 'vitest';

// Computer Use tests simulate a supported Mac even on hosts without sw_vers.
vi.mock('child_process', async importOriginal => {
  const childProcess = await importOriginal<typeof import('child_process')>();
  return {
    ...childProcess,
    execFileSync(...args: Parameters<typeof childProcess.execFileSync>) {
      if (args[0] === '/usr/bin/sw_vers' && args[1]?.[0] === '-productVersion') {
        return '13.0.0\n';
      }
      return childProcess.execFileSync(...args);
    },
  };
});
