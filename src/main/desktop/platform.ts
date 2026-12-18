import { type ChildProcess,execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { dirname, resolve } from 'node:path';
import { promisify } from 'node:util';

import { APP_NAME } from '../appConstants';
import type { NativeImage } from './images';
import { incoming, request, send } from './transport';
import type { BrowserWindow } from './windows';

export * from './images';
export * from './network';
export { safeStorage } from './storage';
export * from './system';

export interface FileFilter { name: string; extensions: string[] }
export interface MessageBoxReturnValue { response: number; checkboxChecked: boolean }
export interface OpenDialogOptions {
  title?: string;
  message?: string;
  defaultPath?: string;
  buttonLabel?: string;
  filters?: FileFilter[];
  properties?: string[];
}
export interface MessageBoxOptions {
  title?: string;
  type?: string;
  message: string;
  detail?: string;
  buttons?: string[];
  defaultId?: number;
  cancelId?: number;
  noLink?: boolean;
  signal?: AbortSignal;
}

type DialogArgs<T> = [T] | [BrowserWindow, T];
function unpack<T>(args: DialogArgs<T>): { options: T; id?: number } {
  return args.length === 1 ? { options: args[0] } : { options: args[1], id: args[0]?.id };
}

export const dialog = {
  async showOpenDialog(...args: DialogArgs<OpenDialogOptions>) {
    const filePaths = await request<string[]>({ type: 'file-dialog', ...unpack(args), save: false });
    return { canceled: !filePaths.length, filePaths };
  },
  async showSaveDialog(...args: DialogArgs<OpenDialogOptions>) {
    const [filePath] = await request<string[]>({ type: 'file-dialog', ...unpack(args), save: true });
    return { canceled: !filePath, filePath };
  },
  async showMessageBox(...args: DialogArgs<MessageBoxOptions>) {
    const { options: { signal, ...options }, id } = unpack(args);
    signal?.throwIfAborted();
    const response = await request<number>({ type: 'message-box', options, id });
    signal?.throwIfAborted();
    return { response, checkboxChecked: false };
  },
  showErrorBox(title: string, message: string): void {
    send({ type: 'message-box', options: { title, message, type: 'error' } });
  },
};

export interface ContextMenuParams {
  formControlType: string;
  isEditable: boolean;
  selectionText: string;
  editFlags: { canCopy: boolean; canCut: boolean; canPaste: boolean; canSelectAll: boolean };
  x: number;
  y: number;
}
export interface MenuItemConstructorOptions {
  label?: string;
  enabled?: boolean;
  checked?: boolean;
  role?: string;
  type?: string;
  click?: () => unknown;
  submenu?: MenuItemConstructorOptions[];
}

const menuActions = new Map<string, () => unknown>();
incoming.on('menu-selected', ({ key }) => {
  const action = menuActions.get(key);
  menuActions.clear();
  action?.();
});

function menuItem({ click, submenu, ...item }: MenuItemConstructorOptions): object {
  const key = randomUUID();
  if (click && item.enabled !== false) menuActions.set(key, click);
  return { ...item, key, submenu: submenu?.map(menuItem) };
}

export class Menu {
  private constructor(private readonly items: MenuItemConstructorOptions[]) {}
  static buildFromTemplate(items: MenuItemConstructorOptions[]): Menu { return new Menu(items); }
  popup({ window, x, y, tray }: { window?: BrowserWindow; x?: number; y?: number; tray?: boolean }): void {
    menuActions.clear();
    send({ type: 'menu-popup', items: this.items.map(menuItem), id: window?.id, x, y, tray });
  }
}

export class Tray extends EventEmitter {
  private readonly onEvent = ({ event }: { event: string }) => this.emit(event);
  constructor(icon: NativeImage) {
    super();
    send({ type: 'tray', action: 'create', ...icon.getSize(), template: icon.template, rgba: icon.toRGBA().toString('base64') });
    incoming.on('tray-event', this.onEvent);
  }
  setToolTip(text: string): void { send({ type: 'tray', action: 'tooltip', text }); }
  popUpContextMenu(menu: Menu): void { menu.popup({ tray: true }); }
  destroy(): void {
    incoming.off('tray-event', this.onEvent);
    send({ type: 'tray', action: 'destroy' });
  }
}

export class Notification extends EventEmitter {
  private readonly key = randomUUID();
  constructor(private readonly options: { title: string; body: string; icon?: NativeImage; timeoutType?: string }) { super(); }
  static isSupported(): boolean { return !!process.env.ASTER_EXECUTABLE; }
  show(): void {
    const { title, body, timeoutType } = this.options;
    send({ type: 'notification', key: this.key, title, body, persistent: timeoutType === 'never' });
  }
  close(): void { this.removeAllListeners(); }
}

const run = promisify(execFile);
async function open(target: string): Promise<void> {
  if (process.platform === 'darwin') await run('/usr/bin/open', [target]);
  else if (process.platform === 'win32') await run('explorer.exe', [target]);
  else await run('xdg-open', [target]);
}

export const shell = {
  async openExternal(url: string): Promise<void> {
    const parsed = new URL(url);
    if (!['https:', 'http:', 'mailto:', 'x-apple.systempreferences:', 'ms-settings:'].includes(parsed.protocol)) {
      throw new Error('Unsupported external URL scheme');
    }
    await open(parsed.href);
  },
  async openPath(path: string): Promise<string> {
    try { await open(resolve(path)); return ''; } catch (error) { return String(error); }
  },
  showItemInFolder(path: string): void {
    const target = resolve(path);
    const reveal = process.platform === 'darwin' ? run('/usr/bin/open', ['-R', target])
      : process.platform === 'win32' ? run('explorer.exe', ['/select,', target]) : open(dirname(target));
    void reveal.catch(error => console.warn('[Shell] Failed to reveal item', error));
  },
};

const blockers = new Map<number, ChildProcess>();
export const powerSaveBlocker = {
  start(_kind: string): number {
    const child = process.platform === 'darwin'
      ? spawn('/usr/bin/caffeinate', ['-i', '-w', String(process.pid)], { stdio: 'ignore' })
      : process.platform === 'win32'
        ? spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
          'Add-Type -Name Power -Namespace Win -MemberDefinition "[DllImport(`"kernel32.dll`")]public static extern uint SetThreadExecutionState(uint mode);"; [Win.Power]::SetThreadExecutionState(2147483649); [Console]::ReadLine()'])
        : spawn('systemd-inhibit', ['--what=sleep', `--who=${APP_NAME}`, 'cat']);
    child.on('error', error => console.warn('[Power] Failed to prevent sleep', error));
    const id = child.pid;
    if (!id) throw new Error('Failed to create sleep blocker');
    blockers.set(id, child);
    child.once('exit', () => blockers.delete(id));
    return id;
  },
  stop(id: number): boolean {
    const child = blockers.get(id);
    blockers.delete(id);
    return child?.kill() ?? false;
  },
  isStarted(id: number): boolean { return blockers.has(id); },
};
