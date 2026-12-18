import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import Database from 'better-sqlite3';

import { APP_ID, APP_NAME, APP_USER_MODEL_ID, DB_FILENAME, LEGACY_DATABASE_FILE } from '../appConstants';
import { type NativeImage, nativeImage } from './images';
import { incoming, request, send } from './transport';

export class Event {
  defaultPrevented = false;

  preventDefault(): void {
    this.defaultPrevented = true;
  }
}

const AppEvent = {
  Activate: 'activate', OpenFile: 'open-file', OpenUrl: 'open-url', Quit: 'quit',
  BeforeQuit: 'before-quit', Ready: 'ready', Instance: 'second-instance',
} as const;

const root = process.env.ASTER_ROOT || process.cwd();
const executable = process.env.ASTER_EXECUTABLE || process.execPath;
const home = os.homedir();
const config = process.env.XDG_CONFIG_HOME || path.join(home, '.config');
const appData = process.platform === 'darwin' ? path.join(home, 'Library', 'Application Support')
  : process.platform === 'win32' ? process.env.APPDATA || path.join(home, 'AppData', 'Roaming') : config;
const desktopFile = `${APP_ID}.desktop`;
const loginFile = process.platform === 'darwin'
  ? path.join(home, 'Library', 'LaunchAgents', `${APP_USER_MODEL_ID}.plist`)
  : path.join(config, 'autostart', desktopFile);
const loginKey = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const autoLaunch = '--auto-launched';

interface LoginSettings {
  openAtLogin: boolean;
}

interface RelaunchOptions {
  execPath?: string;
  args?: string[];
}

function desktopExec(): string {
  return `"${executable.replace(/["`$\\]/g, '\\$&').replaceAll('%', '%%')}"`;
}

const switches = new Map<string, string>();
for (const argument of process.argv.slice(2)) {
  if (!argument.startsWith('--')) continue;
  const [key, ...parts] = argument.slice(2).split('=');
  switches.set(key, parts.join('='));
}

// WebView data is local to this installation. Remember its origin beside the lock,
// before SQLite is renamed, so a backup imported on another machine cannot select it.
export function preserveLegacyWebViewStorage(profile: string, lockDirectory: string): boolean {
  const marker = path.join(lockDirectory, 'previous-webview-origin');
  if (fs.existsSync(marker)) return true;
  if (fs.existsSync(path.join(profile, DB_FILENAME)) || !fs.existsSync(path.join(profile, LEGACY_DATABASE_FILE))) {
    return false;
  }
  fs.writeFileSync(marker, '', { flag: 'wx', mode: 0o600 });
  return true;
}

class Application extends EventEmitter {
  name: string = APP_NAME;
  readonly isPackaged = process.env.ASTER_PACKAGED === '1';
  private ready = false;
  private exiting = false;
  private nextLaunch?: RelaunchOptions;
  private instanceLock?: Database.Database;
  private legacyStorage = false;
  private inbox?: fs.FSWatcher;
  private readonly paths = new Map(Object.entries({
    home, appData, exe: executable, temp: os.tmpdir(),
    desktop: path.join(home, 'Desktop'), downloads: path.join(home, 'Downloads'),
    userData: path.join(appData, this.name),
  }));

  on(event: typeof AppEvent.Instance, listener: (event: Event, argv: string[], cwd: string) => void): this;
  on(event: string | symbol, listener: (...args: any[]) => void): this;
  on(event: string | symbol, listener: (...args: any[]) => void): this { return super.on(event, listener); }

  readonly dock = {
    setIcon: (icon: NativeImage) => send({ type: 'dock', icon: icon.toDataURL() }),
    setBadge: (badge: string) => send({ type: 'dock', badge }),
  };

  readonly commandLine = {
    getSwitchValue: (key: string) => switches.get(key) ?? '',
  };

  setName(name: string): void { this.name = name; }
  getName(): string { return this.name; }
  getAppPath(): string { return root; }
  getVersion(): string { return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version; }
  getLocale(): string { return Intl.DateTimeFormat().resolvedOptions().locale; }
  isReady(): boolean { return this.ready; }
  get usesLegacyWebViewStorage(): boolean { return this.legacyStorage; }

  getPath(key: string): string {
    const value = this.paths.get(key);
    if (!value) throw new Error(`Unknown application path: ${key}`);
    return value;
  }

  setPath(key: string, value: string): void {
    if (!path.isAbsolute(value)) throw new Error(`Expected an absolute application path for ${key}`);
    this.paths.set(key, value);
  }

  getAppMetrics() {
    return [{ pid: process.pid, type: 'Browser', memory: { workingSetSize: process.memoryUsage.rss() / 1024 } }];
  }

  async getFileIcon(file: string): Promise<NativeImage> {
    const data = await request({ type: 'file-icon', file });
    return nativeImage.createFromDataURL(data);
  }

  async whenReady(): Promise<void> {
    if (this.ready) return;
    await new Promise<void>(resolve => setImmediate(resolve));
    if (this.ready) return;
    this.ready = true;
    this.emit(AppEvent.Ready, new Event());
  }

  // A separate SQLite transaction provides a kernel-backed profile lock which
  // survives a profile restore and is released automatically after a crash.
  requestSingleInstanceLock(): boolean {
    if (this.instanceLock) return true;
    const profile = this.getPath('userData');
    const directory = path.join(path.dirname(profile), `.${path.basename(profile)}-gpui`);
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    const lock = new Database(path.join(directory, 'instance.lock'), { timeout: 0 });
    try {
      lock.exec('BEGIN EXCLUSIVE');
    } catch (error) {
      lock.close();
      if ((error as NodeJS.ErrnoException).code !== 'SQLITE_BUSY') throw error;
      const temporary = path.join(directory, randomUUID());
      fs.writeFileSync(temporary, JSON.stringify({ argv: process.argv, cwd: process.cwd() }), { mode: 0o600 });
      fs.renameSync(temporary, `${temporary}.json`);
      return false;
    }
    this.instanceLock = lock;
    this.legacyStorage = preserveLegacyWebViewStorage(profile, directory);
    // Move complete launch envelopes into place atomically. fs.watch can
    // coalesce changes, so drain the entire queue on each notification.
    const drain = () => {
      for (const entry of fs.readdirSync(directory)) {
        if (!/^[a-f0-9-]{36}\.json$/.test(entry)) continue;
        const file = path.join(directory, entry);
        try {
          const { argv, cwd } = JSON.parse(fs.readFileSync(file, 'utf8'));
          if (Array.isArray(argv) && argv.every(arg => typeof arg === 'string') && typeof cwd === 'string') {
            this.emit(AppEvent.Instance, new Event(), argv, cwd);
          }
        } catch (error) {
          console.warn('[GPUI] Failed to read launch arguments', error);
        } finally {
          fs.rmSync(file, { force: true });
        }
      }
    };
    this.inbox = fs.watch(directory, { persistent: false }, drain);
    setImmediate(drain);
    return true;
  }

  setAsDefaultProtocolClient(scheme: string, args: string[] = []): boolean {
    if (!process.env.ASTER_EXECUTABLE || !/^[a-z][a-z0-9+.-]*$/i.test(scheme)) return false;
    // macOS reads CFBundleURLTypes from the signed application bundle.
    if (process.platform === 'darwin') return this.isPackaged;
    const switches = args.filter(arg => arg.startsWith('--')).map(arg => `"${arg.replaceAll('"', '')}"`);
    if (process.platform === 'win32') {
      const key = `HKCU\\Software\\Classes\\${scheme}`;
      const command = [`"${executable}"`, ...switches, '"%1"'].join(' ');
      return spawnSync('reg', ['add', key, '/v', 'URL Protocol', '/d', '', '/f']).status === 0
        && spawnSync('reg', ['add', `${key}\\shell\\open\\command`, '/ve', '/d', command, '/f']).status === 0;
    }
    if (!this.isPackaged) return false;
    const dir = path.join(process.env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'applications');
    const mime = `x-scheme-handler/${scheme}`;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, desktopFile),
      `[Desktop Entry]\nType=Application\nName=${APP_NAME}\nExec=${desktopExec()} %u\nMimeType=${mime};\n`);
    return spawnSync('xdg-mime', ['default', desktopFile, mime]).status === 0;
  }

  getLoginItemSettings() {
    const openAtLogin = process.platform === 'win32'
      ? spawnSync('reg', ['query', loginKey, '/v', this.name], { encoding: 'utf8' }).stdout?.includes(executable) ?? false
      : fs.existsSync(loginFile);
    return {
      openAtLogin, executableWillLaunchAtLogin: openAtLogin,
      wasOpenedAtLogin: process.argv.includes(autoLaunch),
      status: openAtLogin ? 'enabled' : 'disabled',
      launchItems: openAtLogin
        ? [{ name: this.name, path: executable, enabled: true, args: [autoLaunch], scope: 'user' }] : [],
    };
  }

  setLoginItemSettings(settings: LoginSettings): void {
    if (!process.env.ASTER_EXECUTABLE) throw new Error('GPUI application path unavailable');
    if (process.platform === 'win32') {
      if (!settings.openAtLogin && !this.getLoginItemSettings().openAtLogin) return;
      const args = settings.openAtLogin
        ? ['add', loginKey, '/v', this.name, '/d', `"${executable}" ${autoLaunch}`, '/f']
        : ['delete', loginKey, '/v', this.name, '/f'];
      execFileSync('reg', args);
      return;
    }
    if (!settings.openAtLogin) return fs.rmSync(loginFile, { force: true });
    fs.mkdirSync(path.dirname(loginFile), { recursive: true });
    const escaped = executable.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    const content = process.platform === 'darwin'
      ? `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict>
        <key>Label</key><string>${APP_USER_MODEL_ID}</string>
        <key>ProgramArguments</key><array><string>${escaped}</string><string>${autoLaunch}</string></array>
        <key>RunAtLoad</key><true/></dict></plist>`
      : `[Desktop Entry]\nType=Application\nName=${APP_NAME}\nExec=${desktopExec()} ${autoLaunch}\n`;
    fs.writeFileSync(loginFile, content, { mode: 0o600 });
  }

  focus(options?: { steal: boolean }): void { send({ type: 'app', action: 'focus', ...options }); }
  relaunch(options: RelaunchOptions = {}): void { this.nextLaunch = options; }

  quit(): void {
    if (this.exiting) return;
    const event = new Event();
    this.emit(AppEvent.BeforeQuit, event);
    if (!event.defaultPrevented) this.exit();
  }

  exit(code = 0): void {
    if (this.exiting) return;
    this.exiting = true;
    this.inbox?.close();
    this.instanceLock?.close();
    this.emit(AppEvent.Quit, new Event(), code);
    if (this.nextLaunch) {
      const args = this.nextLaunch.args || process.argv.slice(2);
      spawn(this.nextLaunch.execPath || executable, args, { detached: true, stdio: 'ignore' }).unref();
    }
    if (process.env.ASTER_EXECUTABLE && !process.send) send({ type: AppEvent.Quit, code });
    process.stdout.write('', () => process.exit(code));
  }
}

export const app = new Application();
incoming.on('app', ({ event, url, file }) => {
  switch (event) {
    case AppEvent.Quit: app.quit(); break;
    case AppEvent.Activate: app.emit(event, new Event()); break;
    case AppEvent.OpenFile: app.emit(event, new Event(), file); break;
    case AppEvent.OpenUrl: app.emit(event, new Event(), url); break;
  }
});
