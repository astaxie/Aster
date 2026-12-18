import { execFile, execFileSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual, promisify } from 'node:util';

import { Clipboard } from '@napi-rs/clipboard';
import koffi from 'koffi';

import { NativeImage, nativeImage } from './images';
import { incoming, request, send } from './transport';
import type { Point, Rectangle } from './windows';

const mac = process.platform === 'darwin';
const windows = process.platform === 'win32';
const run = promisify(execFile);
const macRunner = '/usr/bin/osascript';

// Only constant programs run through osascript. Clipboard contents always travel via stdin.
function appKit(script: string, input?: string): string {
  return execFileSync(macRunner, ['-l', 'JavaScript', '-e', `ObjC.import('AppKit'); ${script}`], {
    input, encoding: 'utf8', timeout: 4000, maxBuffer: 64 * 1024 * 1024, stdio: 'pipe',
  }).trim();
}

let board: Clipboard | undefined;
function pasteboard(): Clipboard { return board ??= new Clipboard(); }
let currentFormats: string[] | undefined;

export const clipboard = {
  availableFormats(): string[] {
    if (currentFormats) return currentFormats;
    currentFormats = this.inspectFormats();
    queueMicrotask(() => { currentFormats = undefined; });
    return currentFormats;
  },
  inspectFormats(): string[] {
    if (mac) return JSON.parse(appKit('JSON.stringify(ObjC.deepUnwrap($.NSPasteboard.generalPasteboard.types))'));
    if (windows) {
      return JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-Sta', '-Command',
        'Add-Type -AssemblyName System.Windows.Forms; ConvertTo-Json -InputObject @([Windows.Forms.Clipboard]::GetDataObject().GetFormats())'],
      { encoding: 'utf8', timeout: 3000 }));
    }
    return execFileSync('xclip', ['-selection', 'clipboard', '-o', '-t', 'TARGETS'], { encoding: 'utf8', timeout: 2000 }).trim().split('\n');
  },
  has(format: string): boolean { return this.availableFormats().includes(format); },
  readBuffer(format: string): Buffer {
    if (mac) {
      const value = appKit(`const name = $.NSString.alloc.initWithDataEncoding($.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile, $.NSUTF8StringEncoding);
        const data = $.NSPasteboard.generalPasteboard.dataForType(name);
        data.isNil() ? '' : ObjC.unwrap(data.base64EncodedStringWithOptions(0))`, format);
      return Buffer.from(value, 'base64');
    }
    if (windows) {
      const value = execFileSync('powershell.exe', ['-NoProfile', '-Sta', '-Command',
        'Add-Type -AssemblyName System.Windows.Forms; $im = [Windows.Forms.Clipboard]::GetImage(); if ($im) { $stream = New-Object IO.MemoryStream; $im.Save($stream,[Drawing.Imaging.ImageFormat]::Png); [Console]::Write([Convert]::ToBase64String($stream.ToArray())) }'],
      { encoding: 'utf8', timeout: 4000, maxBuffer: 64 * 1024 * 1024 });
      return Buffer.from(value, 'base64');
    }
    return execFileSync('xclip', ['-selection', 'clipboard', '-o', '-t', format], { timeout: 3000, maxBuffer: 64 * 1024 * 1024 });
  },
  readImage(): NativeImage {
    if (!mac) return nativeImage.createFromBuffer(this.readBuffer('image/png'));
    const bytes = appKit(`const im = $.NSImage.alloc.initWithPasteboard($.NSPasteboard.generalPasteboard);
      im.isNil() ? '' : ObjC.unwrap($.NSBitmapImageRep.imageRepWithData(im.TIFFRepresentation).representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $({})).base64EncodedStringWithOptions(0))`);
    return nativeImage.createFromBuffer(Buffer.from(bytes, 'base64'));
  },
  readText(): string { try { return pasteboard().getText(); } catch { return ''; } },
  writeText(value: string): void { pasteboard().setText(value); },
  writeImage(image: NativeImage): void {
    const { width, height } = image.getSize();
    pasteboard().setImage(width, height, image.toRGBA());
  },
  write(value: { text: string; html?: string }): void {
    if (!mac || !value.html) return this.writeText(value.text);
    appKit(`const payload = JSON.parse(ObjC.unwrap($.NSString.alloc.initWithDataEncoding($.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile, $.NSUTF8StringEncoding)));
      const board = $.NSPasteboard.generalPasteboard;
      board.clearContents;
      board.setStringForType(payload.text, $.NSPasteboardTypeString);
      board.setStringForType(payload.html, $.NSPasteboardTypeHTML);`, JSON.stringify(value));
  },
};

export interface Display {
  id: number;
  scaleFactor: number;
  bounds: Rectangle;
  workArea: Rectangle;
  size: { width: number; height: number };
}

function listDisplays(): Display[] {
  if (mac) {
    return JSON.parse(appKit(`const screens = $.NSScreen.screens;
      const top = screens.objectAtIndex(0).frame.size.height;
      function bounds(rect) {
        return { x: rect.origin.x, y: top - rect.origin.y - rect.size.height, width: rect.size.width, height: rect.size.height };
      }
      const result = [];
      for (let i = 0; i < screens.count; i++) {
        const s = screens.objectAtIndex(i);
        result.push({id:ObjC.unwrap(s.deviceDescription.objectForKey('NSScreenNumber')), scaleFactor:s.backingScaleFactor,
          bounds:bounds(s.frame), workArea:bounds(s.visibleFrame), size:s.frame.size});
      }
      JSON.stringify(result)`));
  }
  if (windows) {
    const screens = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      'Add-Type -AssemblyName System.Windows.Forms; ConvertTo-Json -Depth 4 -InputObject @([Windows.Forms.Screen]::AllScreens | Sort-Object Primary -Descending | ForEach-Object { @{ bounds=$_.Bounds; workArea=$_.WorkingArea } })'],
    { encoding: 'utf8', timeout: 3000 });
    const rect = (r: Record<string, number>) => ({ x: r.X, y: r.Y, width: r.Width, height: r.Height });
    return JSON.parse(screens).map((s: Record<string, Record<string, number>>, id: number) => ({
      id, bounds: rect(s.bounds), workArea: rect(s.workArea), size: rect(s.bounds), scaleFactor: 1,
    }));
  }
  const info = execFileSync('xrandr', ['--listactivemonitors'], { encoding: 'utf8', timeout: 1500 });
  return Array.from(info.matchAll(/(\d+)\/\d+x(\d+)\/\d+([+-]\d+)([+-]\d+)/g), (m, id) => {
    const bounds = { x: Number(m[3]), y: Number(m[4]), width: Number(m[1]), height: Number(m[2]) };
    return { id, bounds, workArea: bounds, size: bounds, scaleFactor: 1 };
  });
}

function cursorReader(): () => Point {
  if (mac) {
    const lib = koffi.load('/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics');
    const location = lib.func('CGEventGetLocation', koffi.struct({ x: 'double', y: 'double' }), ['void *']);
    const create = lib.func('void *CGEventCreate(void *)');
    const release = koffi.load('/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation').func('void CFRelease(void *)');
    return () => {
      const event = create(null);
      try { return location(event); } finally { release(event); }
    };
  }
  if (windows) {
    const getCursor = koffi.load('user32.dll').func('GetCursorPos', 'bool', [koffi.out(koffi.pointer(koffi.struct({ x: 'int32_t', y: 'int32_t' })))]);
    return () => { const point = { x: 0, y: 0 }; getCursor(point); return point; };
  }
  return () => {
    const output = execFileSync('xdotool', ['getmouselocation', '--shell'], { encoding: 'utf8', timeout: 1000 });
    return { x: Number(output.match(/^X=(.*)$/m)?.[1]), y: Number(output.match(/^Y=(.*)$/m)?.[1]) };
  };
}

class Screen extends EventEmitter {
  private current?: Display[];
  private cursor?: () => Point;
  private poll?: NodeJS.Timeout;
  private receivesUpdates = false;

  constructor() {
    super();
    if (!mac) return;
    incoming.on('displays', ({ displays }: { displays: Display[] | null }) => {
      this.receivesUpdates = true;
      if (!displays?.length) {
        // AppKit can briefly have no active screens during wake or a display transition.
        if (this.current) this.startPolling();
        return;
      }
      this.update(displays);
    });
  }

  private startPolling(): void {
    if (process.env.ASTER_EXECUTABLE) this.poll ??= setInterval(() => this.refresh(), 15_000).unref();
  }

  getAllDisplays(): Display[] {
    if (!this.current) {
      // Synchronous first access can precede the host's initial snapshot. Hosts
      // without display notifications continue polling for subsequent changes.
      this.refresh();
      if (!this.receivesUpdates) this.startPolling();
    }
    return this.current ?? [];
  }
  private refresh(): void {
    try {
      const next = listDisplays();
      if (next.length === 0) throw new Error('No active displays');
      this.update(next);
    } catch (error) {
      if (this.receivesUpdates) this.startPolling();
      if (this.current) return;
      console.warn('[Screen] Could not resolve active displays', error);
      const bounds = { x: 0, y: 0, width: 1280, height: 800 };
      this.current = [{ id: 0, bounds, workArea: bounds, size: bounds, scaleFactor: 1 }];
    }
  }
  private update(next: Display[]): void {
    if (this.receivesUpdates) {
      clearInterval(this.poll);
      this.poll = undefined;
    }
    const old = this.current;
    this.current = next;
    if (!old) return;
    for (const display of old) {
      if (!next.some(item => item.id === display.id)) this.emit('display-removed', {}, display);
    }
    for (const display of next) {
      const previous = old.find(item => item.id === display.id);
      if (!previous) this.emit('display-added', {}, display);
      else if (!isDeepStrictEqual(display, previous)) this.emit('display-metrics-changed', {}, display);
    }
  }
  getPrimaryDisplay(): Display { return this.getAllDisplays()[0]; }
  getCursorScreenPoint(): Point { return (this.cursor ??= cursorReader())(); }
  screenToDipPoint(point: Point): Point { return point; }
  getDisplayNearestPoint({ x, y }: Point): Display {
    const distance = ({ bounds }: Display) => Math.hypot(
      Math.max(0, bounds.x - x, x - bounds.x - bounds.width),
      Math.max(0, bounds.y - y, y - bounds.y - bounds.height),
    );
    return this.getAllDisplays().reduce((best, next) => distance(best) <= distance(next) ? best : next);
  }
  getDisplayMatching(rect: Rectangle): Display {
    const area = ({ bounds }: Display) => {
      const width = Math.min(rect.x + rect.width, bounds.x + bounds.width) - Math.max(rect.x, bounds.x);
      const height = Math.min(rect.y + rect.height, bounds.y + bounds.height) - Math.max(rect.y, bounds.y);
      return Math.max(0, width) * Math.max(0, height);
    };
    return this.getAllDisplays().reduce((best, next) => area(best) >= area(next) ? best : next, this.getDisplayNearestPoint(rect));
  }
}
export const screen = new Screen();

export const desktopCapturer = {
  async getSources(_options: { types: string[]; thumbnailSize: Display['size'] }) {
    if (!mac) throw new Error('Display capture unavailable on this platform');
    const displays = screen.getAllDisplays();
    const directory = await mkdtemp(join(tmpdir(), 'aster-display-'));
    try {
      const paths = displays.map(display => join(directory, `${display.id}.png`));
      await run('/usr/sbin/screencapture', ['-x', '-t', 'png', ...paths], { timeout: 20_000 });
      return await Promise.all(paths.map(async (path, index) => ({
        display_id: String(displays[index].id), thumbnail: nativeImage.createFromBuffer(await readFile(path)),
      })));
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  },
};

export const nativeTheme = {
  get shouldUseDarkColors(): boolean {
    try {
      if (mac) return execFileSync('/usr/bin/defaults', ['read', '-g', 'AppleInterfaceStyle'], { encoding: 'utf8', stdio: 'pipe' }).trim() === 'Dark';
      if (windows) return /0x0\s*$/.test(execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize', '/v', 'AppsUseLightTheme'], { encoding: 'utf8' }));
      return /dark/.test(execFileSync('gsettings', ['get', 'org.gnome.desktop.interface', 'color-scheme'], { encoding: 'utf8' }));
    } catch { return false; }
  },
};

const shortcuts = new Map<string, { key?: number; run: () => void }>();
incoming.on('shortcut-pressed', ({ key }) => {
  for (const shortcut of shortcuts.values()) if (shortcut.key === key) shortcut.run();
});
export const globalShortcut = {
  register(shortcut: string, run: () => void): boolean {
    if (!shortcut.trim() || shortcuts.has(shortcut)) return false;
    const item: { key?: number; run: () => void } = { run };
    shortcuts.set(shortcut, item);
    void request<number>({ type: 'shortcut', register: true, shortcut }).then(key => {
      item.key = key;
    }, error => {
      if (shortcuts.get(shortcut) === item) shortcuts.delete(shortcut);
      console.warn('[Shortcut] Registration failed', error);
    });
    return true;
  },
  unregister(shortcut: string): void {
    if (!shortcuts.delete(shortcut)) return;
    void request({ type: 'shortcut', register: false, shortcut }).catch(error => console.warn('[Shortcut] Unregister failed', error));
  },
};

export const powerMonitor = new EventEmitter();
const observers = new Map<number, { name: string; callback: (event: string, info: unknown) => void }>();
incoming.on('power', ({ event }) => powerMonitor.emit(event));
incoming.on('workspace', ({ name, info }) => {
  for (const observer of observers.values()) if (observer.name === name) observer.callback(name, info);
});
if (mac && process.env.ASTER_EXECUTABLE && !process.send) send({ type: 'observe-system' });
let observerId = 0;
export const systemPreferences = {
  isTrustedAccessibilityClient(prompt: boolean): boolean {
    if (!mac) return false;
    const api = koffi.load('/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices');
    const trusted = !!api.func('bool AXIsProcessTrusted(void)')();
    if (!trusted && prompt) void run('/usr/bin/open', ['x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility']);
    return trusted;
  },
  getMediaAccessStatus(kind: string): string {
    if (!mac) return 'unknown';
    if (kind === 'screen') {
      const core = koffi.load('/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics');
      return core.func('bool CGPreflightScreenCaptureAccess(void)')() ? 'granted' : 'not-determined';
    }
    // The system WebView owns microphone consent. Only WebKit can prompt for the site.
    return 'not-determined';
  },
  async askForMediaAccess(kind: string): Promise<boolean> {
    return this.getMediaAccessStatus(kind) === 'granted';
  },
  subscribeWorkspaceNotification(name: string, callback: (event: string, info: unknown) => void): number {
    if (!mac || !/^NSWorkspaceDid(Activate|Terminate)ApplicationNotification$/.test(name)) throw new Error('Unsupported workspace notification');
    const id = ++observerId;
    observers.set(id, { name, callback });
    return id;
  },
  unsubscribeWorkspaceNotification(id: number): void {
    observers.delete(id);
  },
};
