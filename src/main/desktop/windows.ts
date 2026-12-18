import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { pathToFileURL } from 'node:url';

import { WindowHoverEvent } from '../../shared/app/constants';
import { app, Event } from './app';
import { type NativeImage, nativeImage, type Session, session } from './platform';
import { incoming, request, send } from './transport';
import { encodeWire } from './wire';

export interface Point { x: number; y: number }
export interface Rectangle extends Point { width: number; height: number }
export interface Input {
  type: string;
  key: string;
  code: string;
  control: boolean;
  meta: boolean;
  alt: boolean;
  shift: boolean;
}
export interface KeyboardInputEvent { type: string; keyCode: string; modifiers?: string[] }
export interface MouseInputEvent extends Point { type: string }
export interface NavigationEntry { url: string; title: string }
export interface LoadURLOptions {
  httpReferrer?: string | { url: string; policy: string };
  postData?: unknown[];
  extraHeaders?: string;
  userAgent?: string;
}
export interface WebPreferences {
  preload?: string;
  partition?: string;
  session?: Session;
  devTools?: boolean;
}
export interface WebContentsViewConstructorOptions {
  webContents?: WebContents;
  webPreferences?: WebPreferences;
}
export interface BrowserWindowConstructorOptions extends Partial<Rectangle>, WebContentsViewConstructorOptions {
  title?: string;
  parent?: BrowserWindow;
  show?: boolean;
  modal?: boolean;
  acceptFirstMouse?: boolean;
  /** Report pointer entry and exit even when a macOS panel is inactive. */
  trackHover?: boolean;
  alwaysOnTop?: boolean;
  backgroundColor?: string;
  [key: string]: unknown;
}
interface OpenDetails {
  url: string;
  frameName: string;
  referrer: { url: string; policy: string };
  postBody?: { data: unknown[]; contentType: string; boundary?: string };
}
interface OpenResponse {
  action: 'allow' | 'deny';
  overrideBrowserWindowOptions?: BrowserWindowConstructorOptions;
  createWindow?(options: BrowserWindowConstructorOptions): WebContents;
}

const WindowEvent = {
  Focus: 'focus', Blur: 'blur', Show: 'show', Hide: 'hide', Close: 'close', Closed: 'closed',
  Maximize: 'maximize', Unmaximize: 'unmaximize', Minimize: 'minimize', Restore: 'restore',
  EnterFullScreen: 'enter-full-screen', LeaveFullScreen: 'leave-full-screen',
  Resize: 'resize', Move: 'move', Bounds: 'bounds', Ready: 'ready-to-show',
  Open: 'window-open', Navigation: 'will-navigate', Redirect: 'will-redirect',
  Load: 'did-finish-load', Error: 'did-fail-load', Start: 'did-start-loading', Stop: 'did-stop-loading',
  Title: 'page-title-updated', Gone: 'render-process-gone', Input: 'before-input-event', Zoom: 'zoom-changed',
} as const;

interface NativeEvent extends Partial<Rectangle> {
  id: number;
  event: string;
  bounds?: Rectangle;
  navigation?: number;
  title?: string;
  url?: string;
  frameName?: string;
  pid?: number;
  error?: string;
  code?: number;
  input?: Input;
  direction?: string;
}

let nextId = 1;
const contentsById = new Map<number, WebContents>();
const windows = new Map<number, BrowserWindow>();
let focusedId: number | undefined;

export const webContents = {
  fromId: (id: number) => contentsById.get(id),
  getAllWebContents: () => Array.from(contentsById.values()),
};

incoming.on('eval-result', ({ id, ticket, value, error }) => {
  webContents.fromId(id)?.emit(`evaluation:${ticket}`, value, error);
});

class NavigationHistory {
  private entries: NavigationEntry[] = [];
  private index = -1;

  constructor(private readonly contents: WebContents) {}

  getAllEntries(): NavigationEntry[] { return this.entries.map(entry => ({ ...entry })); }
  getActiveIndex(): number { return this.index; }
  getEntryAtIndex(index: number): NavigationEntry | undefined { return this.entries[index]; }
  goToOffset(offset: number): Promise<void> {
    const index = this.index + offset;
    return this.contents.loadURL(this.entries[index].url, {}, index);
  }
  canGoBack(): boolean { return this.index > 0; }
  canGoForward(): boolean { return this.index < this.entries.length - 1; }
  goBack(): void { if (this.canGoBack()) this.go(this.index - 1); }
  goForward(): void { if (this.canGoForward()) this.go(this.index + 1); }

  private go(index: number): void {
    void this.contents.loadURL(this.entries[index].url, {}, index).catch(error => {
      console.warn('[GPUI] History navigation failed', error);
    });
  }

  commit(url: string, title: string, index?: number): void {
    if (index !== undefined) this.index = index;
    else if (this.entries[this.index]?.url !== url) this.entries.length = ++this.index;
    this.entries[this.index] = { url, title };
  }

  async restore({ entries, index }: { entries: NavigationEntry[]; index: number }): Promise<void> {
    if (!entries[index]) throw new Error('Invalid browser history position');
    this.entries = entries.slice();
    await this.contents.loadURL(entries[index].url, {}, index);
  }
}

// WebKit exposes no Chromium debugging endpoint. Fail operations explicitly
// when a platform does not implement the underlying debugging protocol.
export class Debugger extends EventEmitter {
  constructor(private readonly contents: WebContents) { super(); }
  isAttached(): boolean { return false; }
  attach(_version?: string): never { throw new Error('The system WebView does not provide CDP'); }
  detach(): void { this.removeAllListeners(); }
  async sendCommand(command: string, options?: object): Promise<any> {
    if (command === 'Page.captureScreenshot') {
      const image = await this.contents.capturePage((options as { clip?: Rectangle })?.clip);
      return { data: image.toPNG().toString('base64') };
    }
    throw new Error(`Unsupported WebView debugging command: ${command}`);
  }
}

function aborted(): Error {
  return Object.assign(new Error('Navigation aborted'), { code: 'ERR_ABORTED', errno: -3 });
}

export class WebContents extends EventEmitter {
  readonly id = nextId++;
  readonly session: Session;
  readonly preload?: string;
  readonly navigationHistory = new NavigationHistory(this);
  readonly debugger = new Debugger(this);
  mainFrame = { url: '', routingId: this.id };
  private title = '';
  private zoom = 1;
  private pid = 0;
  private navigation = 0;
  private loading?: { resolve(): void; reject(error: Error): void; index?: number };
  private openHandler?: (details: OpenDetails) => OpenResponse;

  on(event: 'did-create-window', listener: (child: BrowserWindow, details: OpenDetails) => void): this;
  on(event: string | symbol, listener: (...args: any[]) => void): this;
  on(event: string | symbol, listener: (...args: any[]) => void): this { return super.on(event, listener); }

  constructor(private readonly view: WebContentsView, private readonly preferences: WebPreferences) {
    super();
    this.session = preferences.session || (preferences.partition ? session.fromPartition(preferences.partition) : session.defaultSession);
    this.preload = preferences.preload;
    contentsById.set(this.id, this);
  }

  getURL(): string { return this.mainFrame.url; }
  getTitle(): string { return this.title; }
  getOSProcessId(): number { return this.pid; }
  getZoomFactor(): number { return this.zoom; }
  isDestroyed(): boolean { return !contentsById.has(this.id); }
  isFocused(): boolean { return focusedId === this.id; }
  isLoading(): boolean { return Boolean(this.loading); }
  isLoadingMainFrame(): boolean { return this.isLoading(); }
  isWaitingForResponse(): boolean { return this.isLoading(); }
  getOwnerBrowserWindow(): BrowserWindow | null { return this.view.owner; }

  async loadURL(url: string, options: LoadURLOptions = {}, index?: number): Promise<void> {
    if (this.isDestroyed()) throw aborted();
    if (!this.session.webRequest.allows(url)) throw new Error('Navigation blocked by session policy');
    const headers = this.session.webRequest.responseHeaders(url, this.id);
    this.loading?.reject(aborted());
    const loaded = Promise.withResolvers<void>();
    this.loading = { ...loaded, index };
    this.mainFrame = { url, routingId: this.id };
    this.title = '';
    this.navigation++;
    try {
      this.emit(WindowEvent.Start, new Event());
      const details = Object.assign(new Event(), { url, isMainFrame: true, isSameDocument: false });
      this.emit('did-start-navigation', details, url, false, true);
      send({
        type: 'open', id: this.id, url, navigation: this.navigation, preload: this.preload,
        partition: this.session.nativePartition, csp: headers['Content-Security-Policy'],
        devTools: this.preferences.devTools, ...this.view.openOptions(), ...options,
        legacyUiOrigin: app.usesLegacyWebViewStorage,
      });
    } catch (error) {
      this.loading = undefined;
      throw error;
    }
    return loaded.promise;
  }

  reload(): void { void this.loadURL(this.getURL()).catch(error => console.warn('[GPUI] Reload failed', error)); }
  reloadIgnoringCache(): void { this.reload(); }
  stop(): void {
    this.view.command('stop');
    this.loading?.reject(aborted());
    this.loading = undefined;
    this.emit(WindowEvent.Stop, new Event());
  }

  setWindowOpenHandler(handler: (details: OpenDetails) => OpenResponse): void { this.openHandler = handler; }

  private openPopup(url: string, frameName = ''): void {
    const details = { url, frameName, referrer: { url: this.getURL(), policy: 'default' } };
    const result = this.openHandler?.(details);
    if (result?.action !== 'allow') return;
    const options = result.overrideBrowserWindowOptions || {};
    if (result.createWindow) {
      result.createWindow(options);
      return;
    }
    const popup = new BrowserWindow(options);
    this.emit('did-create-window', popup, details);
    void popup.loadURL(url).catch(error => console.warn('[GPUI] Popup load failed', error));
  }

  receive(message: NativeEvent): void {
    if (message.navigation !== undefined && message.navigation !== this.navigation) return;
    const { event, url = this.getURL(), title = this.title } = message;
    const details = Object.assign(new Event(), { url, isMainFrame: true });
    if (message.pid) this.pid = message.pid;
    switch (event) {
      case WindowEvent.Navigation:
      case WindowEvent.Redirect:
        this.emit('will-frame-navigate', details, url);
        this.emit(event, details, url);
        if (!details.defaultPrevented) {
          void this.loadURL(url).catch(error => console.warn('[GPUI] Navigation failed', error));
        }
        break;
      case WindowEvent.Open:
        this.openPopup(url, message.frameName);
        break;
      case WindowEvent.Load: {
        const pending = this.loading;
        this.loading = undefined;
        this.mainFrame.url = url;
        this.title = title;
        this.navigationHistory.commit(url, title, pending?.index);
        pending?.resolve();
        this.emit('did-navigate', details, url);
        this.emit('dom-ready', details);
        this.emit(event, details);
        this.emit(WindowEvent.Stop, details);
        this.view.emit(WindowEvent.Ready);
        break;
      }
      case WindowEvent.Gone:
      case WindowEvent.Error: {
        const error = Object.assign(new Error(message.error || 'WebView navigation failed'), { errno: message.code || -2 });
        this.loading?.reject(error);
        this.loading = undefined;
        if (event === WindowEvent.Gone) {
          this.emit(event, details, message);
          app.emit(event, details, this, message);
        } else this.emit(event, details, error.errno, error.message, url, true);
        this.emit(WindowEvent.Stop, details);
        break;
      }
      case WindowEvent.Title:
        this.title = title;
        this.emit(event, details, title);
        break;
      case WindowEvent.Input: this.emit(event, details, message.input); break;
      case WindowEvent.Zoom: this.emit(event, details, message.direction); break;
      default: this.view.receive(message);
    }
  }

  send(channel: string, ...args: unknown[]): void {
    if (!this.isDestroyed()) send({ type: 'deliver', id: this.id, channel, args: encodeWire(args) });
  }

  postMessage(channel: string, value: unknown, transfer: { transfer(sender: WebContents): string }[]): void {
    if (this.isDestroyed()) throw new Error('WebView closed');
    const ports = transfer.map(port => port.transfer(this));
    send({ type: 'deliver', id: this.id, channel, args: [encodeWire(value)], ports });
  }

  async executeJavaScript(script: string, _userGesture?: boolean): Promise<any> {
    if (this.isDestroyed()) throw new Error('WebView closed');
    const ticket = randomUUID();
    const event = `evaluation:${ticket}`;
    const result = Promise.withResolvers<unknown>();
    const cancel = () => result.reject(aborted());
    const timer = setTimeout(() => result.reject(new Error('WebView evaluation timed out')), 120_000);
    this.once(event, (value, error) => error ? result.reject(new Error(error)) : result.resolve(value));
    this.once(WindowEvent.Start, cancel);
    this.once('destroyed', cancel);
    try {
      send({ type: 'eval', id: this.id, script, ticket });
      return await result.promise;
    } finally {
      clearTimeout(timer);
      this.removeAllListeners(event);
      this.off(WindowEvent.Start, cancel);
      this.off('destroyed', cancel);
    }
  }

  async capturePage(rect?: Rectangle, options?: object): Promise<NativeImage> {
    const result = await request({ type: 'capture', id: this.id, rect, ...options });
    return nativeImage.createFromBuffer(Buffer.from(result, 'base64'));
  }

  setZoomFactor(factor: number): void {
    if (!Number.isFinite(factor) || factor <= 0) throw new Error('Invalid page zoom');
    this.zoom = factor;
    this.view.command('zoom', factor);
  }
  setAudioMuted(value: boolean): void { this.view.command('muted', value); }
  focus(): void { this.view.command(WindowEvent.Focus); }
  invalidate(): void { this.view.command('invalidate'); }
  openDevTools(options?: object): void { this.view.command('devtools', options); }
  sendInputEvent(input: KeyboardInputEvent): void { this.view.command('input', input); }
  startDrag({ file, icon }: { file: string; icon: NativeImage }): void {
    this.view.command('drag', { file, icon: icon.toDataURL() });
  }
  forcefullyCrashRenderer(): void { this.view.destroy(); }
  close(): void { this.view.destroy(); }
  dispose(): void {
    contentsById.delete(this.id);
    this.loading?.reject(aborted());
    this.loading = undefined;
    this.emit('destroyed');
    this.removeAllListeners();
  }
}

export class WebContentsView extends EventEmitter {
  readonly webContents: WebContents;
  readonly id: number;
  owner: BrowserWindow | null = null;
  protected visible = true;
  protected bounds: Rectangle = { x: 0, y: 0, width: 800, height: 600 };
  protected backgroundColor?: string;

  constructor(options: WebContentsViewConstructorOptions = {}) {
    super();
    this.webContents = new WebContents(this, options.webPreferences || {});
    this.id = this.webContents.id;
    app.emit('web-contents-created', new Event(), this.webContents);
  }

  openOptions(): BrowserWindowConstructorOptions {
    return {
      ...this.bounds, child: true, visible: this.visible && !!this.owner,
      backgroundColor: this.backgroundColor, parentId: this.owner?.id,
    };
  }

  command(action: string, value?: unknown): void {
    if (this.webContents.getURL() && !this.webContents.isDestroyed()) send({ type: 'window', id: this.id, action, value });
  }

  getVisible(): boolean { return this.visible; }
  getBounds(): Rectangle { return { ...this.bounds }; }
  setBounds(bounds: Partial<Rectangle>, _animate?: boolean): void {
    this.bounds = { ...this.bounds, ...bounds };
    this.command(WindowEvent.Bounds, this.bounds);
  }
  setBackgroundColor(color: string): void {
    this.backgroundColor = color;
    this.command('background', color);
  }
  setVisible(visible: boolean): void {
    if (this.visible === visible) return;
    this.visible = visible;
    const action = visible ? WindowEvent.Show : WindowEvent.Hide;
    this.command(action);
    this.emit(action);
  }

  receive(message: NativeEvent): void {
    const { event } = message;
    switch (event) {
      case WindowEvent.Resize:
      case WindowEvent.Move:
      case WindowEvent.Bounds: {
        const { x, y, width, height } = message.bounds || message;
        const previous = this.bounds;
        this.bounds = { x: x ?? previous.x, y: y ?? previous.y, width: width ?? previous.width, height: height ?? previous.height };
        if (previous.width !== this.bounds.width || previous.height !== this.bounds.height) this.emit(WindowEvent.Resize);
        if (previous.x !== this.bounds.x || previous.y !== this.bounds.y) this.emit(WindowEvent.Move);
        return;
      }
      case WindowEvent.Focus:
        if (focusedId === this.id) return;
        if (focusedId) contentsById.get(focusedId)?.receive({ id: focusedId, event: WindowEvent.Blur });
        focusedId = this.id;
        if (this.owner) app.emit('browser-window-focus', new Event(), this.owner);
        break;
      case WindowEvent.Blur:
        if (focusedId !== this.id) return;
        focusedId = undefined;
        break;
      case WindowEvent.Show: this.visible = true; break;
      case WindowEvent.Hide: this.visible = false; break;
      case WindowHoverEvent.Enter:
      case WindowHoverEvent.Leave: break;
      case WindowEvent.Closed:
      case WindowEvent.Close: return this.destroy();
      default: return;
    }
    this.emit(event, new Event());
  }

  destroy(): void {
    if (this.webContents.isDestroyed()) return;
    this.command(WindowEvent.Close);
    if (focusedId === this.id) focusedId = undefined;
    this.webContents.dispose();
    this.emit(WindowEvent.Closed);
    this.removeAllListeners();
  }
}

export class BrowserWindow extends WebContentsView {
  private maximized = false;
  private minimized = false;
  private fullscreen = false;
  private alwaysOnTop: boolean;
  private normal?: Rectangle;
  private readonly children = new Set<WebContentsView>();
  readonly contentView = {
    addChildView: (view: WebContentsView, index?: number) => {
      if (view.owner !== this) view.owner?.contentView.removeChildView(view);
      this.children.add(view);
      view.owner = this;
      view.command('attach', { parentId: this.id, index, visible: view.getVisible() });
    },
    removeChildView: (view: WebContentsView) => {
      if (!this.children.delete(view)) return;
      view.owner = null;
      view.command('detach');
    },
  };

  constructor(private readonly options: BrowserWindowConstructorOptions = {}) {
    super(options);
    const { x = 0, y = 0, width = 800, height = 600 } = options;
    this.bounds = { x, y, width, height };
    this.owner = this;
    this.visible = options.show !== false;
    this.backgroundColor = options.backgroundColor;
    this.alwaysOnTop = !!options.alwaysOnTop;
    windows.set(this.id, this);
  }

  static getAllWindows(): BrowserWindow[] { return Array.from(windows.values()); }
  static getFocusedWindow(): BrowserWindow | null { return contentsById.get(focusedId)?.getOwnerBrowserWindow() ?? null; }
  static fromWebContents(value: WebContents): BrowserWindow | null { return value.getOwnerBrowserWindow(); }

  override openOptions(): BrowserWindowConstructorOptions {
    const { parent, type: windowType, webPreferences: _preferences, icon: _icon, webContents: _contents, ...options } = this.options;
    return {
      ...options, ...this.bounds, windowType, title: options.title || app.name, parentId: parent?.id,
      backgroundColor: this.backgroundColor, visible: this.visible, maximized: this.maximized,
      alwaysOnTop: this.alwaysOnTop, child: false,
    };
  }

  loadURL(url: string, options?: LoadURLOptions): Promise<void> { return this.webContents.loadURL(url, options); }
  loadFile(file: string, options?: { query?: Record<string, string>; hash?: string }): Promise<void> {
    const url = pathToFileURL(file);
    if (options?.query) url.search = new URLSearchParams(options.query).toString();
    if (options?.hash) url.hash = options.hash;
    return this.loadURL(url.href);
  }
  getChildWindows(): BrowserWindow[] { return BrowserWindow.getAllWindows().filter(win => win.options.parent === this); }
  getNormalBounds(): Rectangle { return this.normal ? { ...this.normal } : this.getBounds(); }
  getContentBounds(): Rectangle { return this.getBounds(); }
  getContentSize(): [number, number] { return [this.bounds.width, this.bounds.height]; }
  isDestroyed(): boolean { return this.webContents.isDestroyed(); }
  isVisible(): boolean { return this.visible && !this.isDestroyed(); }
  isFocused(): boolean { return BrowserWindow.getFocusedWindow() === this; }
  isMinimized(): boolean { return this.minimized; }
  isMaximized(): boolean { return this.maximized; }
  isFullScreen(): boolean { return this.fullscreen; }
  isAlwaysOnTop(): boolean { return this.alwaysOnTop; }
  isModal(): boolean { return !!this.options.modal; }
  isEnabled(): boolean { return !this.getChildWindows().some(win => win.isVisible() && win.isModal()); }
  setMenu(menu: unknown): void { this.command('menu', menu); }
  setMenuBarVisibility(value: boolean): void { this.command('menu-visible', value); }
  setTitle(title: string): void { this.options.title = title; this.command('title', title); }
  setTitleBarOverlay(value: object): void { this.command('titlebar', value); }
  setWindowButtonPosition(point: Point): void { this.command('window-buttons', point); }
  setOverlayIcon(image: NativeImage | null, description: string): void {
    this.command('overlay-icon', { image: image?.toDataURL(), description });
  }
  flashFrame(value: boolean): void { this.command('flash', value); }
  setFocusable(value: boolean): void { this.options.focusable = value; this.command('focusable', value); }
  setOpacity(value: number): void { this.options.opacity = value; this.command('opacity', value); }
  setIgnoreMouseEvents(ignore: boolean, options?: object): void {
    this.options.ignoreMouseEvents = ignore;
    this.command('mouse', { ignore, ...options });
  }
  setVisibleOnAllWorkspaces(enabled: boolean, options?: { visibleOnFullScreen?: boolean; skipTransformProcessType?: boolean }): void {
    this.options.allWorkspaces = enabled;
    this.options.visibleOnFullScreen = options?.visibleOnFullScreen;
    this.command('all-workspaces', { enabled, ...options });
  }
  setAlwaysOnTop(value: boolean, level?: string): void {
    this.alwaysOnTop = value;
    this.options.alwaysOnTopLevel = level;
    this.command('always-on-top', { enabled: value, level });
  }
  setMinimumSize(width: number, height: number): void {
    this.options.minWidth = width;
    this.options.minHeight = height;
    this.command('minimum', { width, height });
  }
  setContentSize(width: number, height: number, animate?: boolean): void { this.setBounds({ width, height }, animate); }
  setFullScreen(value: boolean): void { this.command('fullscreen', value); }
  focus(): void { this.command(WindowEvent.Focus); }
  moveTop(): void { this.command('raise'); }
  show(): void { this.setVisible(true); this.focus(); }
  showInactive(): void { this.setVisible(true); }
  hide(): void { this.setVisible(false); }
  maximize(): void {
    if (!this.webContents.getURL()) this.maximized = true;
    this.command(WindowEvent.Maximize);
  }
  unmaximize(): void { this.command(WindowEvent.Unmaximize); }
  minimize(): void { this.command(WindowEvent.Minimize); }
  restore(): void { this.command(WindowEvent.Restore); }

  override receive(message: NativeEvent): void {
    switch (message.event) {
      case WindowEvent.Close: return this.close();
      case WindowEvent.Maximize:
        this.normal ??= this.getBounds();
        this.maximized = true;
        break;
      case WindowEvent.Unmaximize: this.maximized = false; this.normal = undefined; break;
      case WindowEvent.Minimize: this.minimized = true; break;
      case WindowEvent.Restore: this.minimized = false; break;
      case WindowEvent.EnterFullScreen: this.fullscreen = true; break;
      case WindowEvent.LeaveFullScreen: this.fullscreen = false; break;
      default: return super.receive(message);
    }
    this.emit(message.event, new Event());
  }

  close(): void {
    if (this.isDestroyed()) return;
    const event = new Event();
    this.emit(WindowEvent.Close, event);
    if (!event.defaultPrevented) this.destroy();
  }

  override destroy(): void {
    if (this.isDestroyed()) return;
    for (const child of this.getChildWindows()) child.destroy();
    for (const view of this.children) view.destroy();
    windows.delete(this.id);
    super.destroy();
    if (windows.size === 0) app.emit('window-all-closed');
  }
}

incoming.on('event', (message: NativeEvent) => contentsById.get(message.id)?.receive(message));
