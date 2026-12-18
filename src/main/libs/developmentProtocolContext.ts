import path from 'node:path';

export const DevelopmentProtocolSwitch = {
  UserDataDir: 'aster-dev-user-data-dir',
  StartUrl: 'aster-dev-start-url',
} as const;

interface DevelopmentEnvironment {
  NODE_ENV?: string;
  GPUI_START_URL?: string;
  ASTER_DEV_USER_DATA_DIR?: string;
}

interface DevelopmentLaunchContext {
  userDataDir?: string;
  isDev: boolean;
  serverUrl: string;
}

function absoluteDirectory(value?: string): string | undefined {
  const directory = value?.trim();
  return directory && path.isAbsolute(directory) ? directory : undefined;
}

function loopbackServerUrl(value?: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if ((url.protocol !== 'http:' && url.protocol !== 'https:')
      || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
      || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
      return undefined;
    }
    return url.origin;
  } catch {
    return undefined;
  }
}

/** OS protocol launches do not inherit the shell environment of the running app. */
export function resolveDevelopmentLaunchContext(input: {
  isPackaged: boolean;
  environment: DevelopmentEnvironment;
  userDataDirArgument?: string;
  startUrlArgument?: string;
}): DevelopmentLaunchContext {
  const { environment } = input;
  const argumentServerUrl = input.isPackaged ? undefined : loopbackServerUrl(input.startUrlArgument);
  return {
    userDataDir: input.isPackaged ? undefined
      : absoluteDirectory(input.userDataDirArgument)
        ?? absoluteDirectory(environment.ASTER_DEV_USER_DATA_DIR),
    isDev: environment.NODE_ENV === 'development' || Boolean(argumentServerUrl),
    serverUrl: argumentServerUrl || environment.GPUI_START_URL || 'http://localhost:5175',
  };
}

/** Keep the same single-instance profile and renderer when Windows/Linux relaunch Desktop. */
export function buildDevelopmentProtocolArgs(input: {
  userDataDir: string;
  isDev: boolean;
  serverUrl: string;
}): string[] {
  const args: string[] = [];
  const directory = absoluteDirectory(input.userDataDir);
  if (directory) args.push(`--${DevelopmentProtocolSwitch.UserDataDir}=${directory}`);
  const serverUrl = input.isDev ? loopbackServerUrl(input.serverUrl) : undefined;
  if (serverUrl) args.push(`--${DevelopmentProtocolSwitch.StartUrl}=${serverUrl}`);
  return args;
}
