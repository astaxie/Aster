import { execFileSync } from 'node:child_process';

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('node:child_process', async importOriginal => ({
  ...await importOriginal<typeof import('node:child_process')>(), execFileSync: vi.fn(),
}));
vi.mock('./transport', async () => {
  const { EventEmitter } = await import('node:events');
  return { incoming: new EventEmitter(), send: vi.fn(), request: vi.fn() };
});
vi.mock('@napi-rs/clipboard', () => ({ Clipboard: vi.fn() }));
vi.mock('koffi', () => ({ default: {} }));
vi.mock('./images', () => ({ nativeImage: {} }));

const bounds = { x: 0, y: 0, width: 1440, height: 900 };
const primary = { id: 1, scaleFactor: 2, bounds, workArea: bounds, size: { width: 1440, height: 900 } };
const external = { ...primary, id: 2, bounds: { ...bounds, x: -1440 } };

describe('macOS display notifications', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    vi.stubEnv('ASTER_EXECUTABLE', '/test/aster');
    vi.stubGlobal('process', Object.create(process, { platform: { value: 'darwin' } }));
  });

  afterEach(async () => {
    const { incoming } = await import('./transport');
    incoming.removeAllListeners();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  test('uses the first host snapshot and emits only actual changes without polling', async () => {
    const { screen } = await import('./system');
    const { incoming } = await import('./transport');
    const added = vi.fn();
    const removed = vi.fn();
    const changed = vi.fn();
    screen.on('display-added', added);
    screen.on('display-removed', removed);
    screen.on('display-metrics-changed', changed);
    incoming.emit('displays', { displays: [primary] });
    expect(screen.getPrimaryDisplay()).toEqual(primary);
    incoming.emit('displays', { displays: [primary, external] });
    expect(screen.getDisplayNearestPoint({ x: -30, y: 150 })).toEqual(external);
    expect(added).toHaveBeenCalledExactlyOnceWith({}, external);
    const resized = { ...primary, workArea: { ...bounds, height: 820 } };
    incoming.emit('displays', { displays: [resized] });
    incoming.emit('displays', { displays: [structuredClone(resized)] });
    expect(removed).toHaveBeenCalledExactlyOnceWith({}, external);
    expect(changed).toHaveBeenCalledExactlyOnceWith({}, resized);
    vi.advanceTimersByTime(60_000);
    expect(execFileSync).not.toHaveBeenCalled();
  });

  test('stops the early fallback and recovers from an empty wake snapshot', async () => {
    const { screen } = await import('./system');
    const { incoming } = await import('./transport');
    vi.mocked(execFileSync).mockReturnValueOnce(JSON.stringify([primary]));
    expect(screen.getPrimaryDisplay()).toEqual(primary);
    incoming.emit('displays', { displays: [primary, external] });
    vi.advanceTimersByTime(30_000);
    expect(execFileSync).toHaveBeenCalledOnce();
    incoming.emit('displays', { displays: null });
    incoming.emit('displays', { displays: [] });
    vi.mocked(execFileSync).mockReturnValueOnce('[]').mockReturnValueOnce(JSON.stringify([primary]));
    vi.advanceTimersByTime(15_000);
    expect(screen.getAllDisplays()).toEqual([primary, external]);
    vi.advanceTimersByTime(60_000);
    expect(screen.getAllDisplays()).toEqual([primary]);
    expect(execFileSync).toHaveBeenCalledTimes(3);
  });
});
