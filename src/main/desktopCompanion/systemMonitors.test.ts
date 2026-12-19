import { describe, expect, test, vi } from 'vitest';

vi.mock('@desktop', () => ({ systemPreferences: {} }));
vi.mock('./windowsNative', () => ({ loadWindowsNative: () => null }));

vi.mock('../desktop/transport', async () => {
  const { EventEmitter } = await import('node:events');
  return { incoming: new EventEmitter(), send: vi.fn() };
});

const { incoming, send } = await import('../desktop/transport');
const { CompanionFileDragMonitor, FileDragEvent } = await import('./fileDragMonitor');
const { parseRunningApplication, parseRunningApplicationPid } = await import('./foregroundAppMonitor');

describe('foreground app notifications', () => {
  test('reads the bundle id and pid out of the NSRunningApplication description', () => {
    const payload = {
      NSWorkspaceApplicationKey: '<NSRunningApplication: 0x11400f0c720 (com.apple.finder - 629) LSASN:{hi=0x0;lo=0xf00f}>',
    };
    expect(parseRunningApplication(payload)).toBe('com.apple.finder');
    expect(parseRunningApplicationPid(payload)).toBe(629);
  });

  test('ignores payloads it cannot read', () => {
    expect(parseRunningApplication({})).toBeNull();
    expect(parseRunningApplication(null)).toBeNull();
    expect(parseRunningApplication({ NSWorkspaceApplicationKey: '<NSRunningApplication: 0x1>' })).toBeNull();
    expect(parseRunningApplicationPid({})).toBeNull();
    expect(parseRunningApplicationPid({ NSWorkspaceApplicationKey: '<NSRunningApplication: 0x1>' })).toBeNull();
  });
});

describe('macOS drag notifications', () => {
  test('ends an active drag once and ignores events queued before a restart', ({ onTestFinished }) => {
    vi.stubGlobal('process', Object.create(process, { platform: { value: 'darwin' } }));
    const monitor = new CompanionFileDragMonitor();
    onTestFinished(() => {
      monitor.stop();
      vi.unstubAllGlobals();
    });
    const start = vi.fn();
    const end = vi.fn();
    monitor.on(FileDragEvent.Start, start);
    monitor.on(FileDragEvent.End, end);
    monitor.start();
    monitor.start();
    expect(send).toHaveBeenCalledTimes(1);
    const generation = (vi.mocked(send).mock.calls[0][0] as { generation: number }).generation;
    const entry = { generation, event: FileDragEvent.Start, paths: ['/tmp/a.docx'] };
    incoming.emit('file-drag', { ...entry, paths: [] });
    expect(start).not.toHaveBeenCalled();
    incoming.emit('file-drag', entry);
    incoming.emit('file-drag', entry);
    expect(start).toHaveBeenCalledExactlyOnceWith({ paths: entry.paths });
    monitor.stop();
    monitor.stop();
    expect(end).toHaveBeenCalledOnce();
    expect(incoming.listenerCount('file-drag')).toBe(0);
    expect(send).toHaveBeenLastCalledWith({ type: 'observe-file-drag', enabled: false, generation });

    monitor.start();
    incoming.emit('file-drag', entry);
    expect(start).toHaveBeenCalledOnce();
    const latest = (vi.mocked(send).mock.calls.at(-1)![0] as { generation: number }).generation;
    incoming.emit('file-drag', { ...entry, generation: latest });
    incoming.emit('file-drag', { generation, event: FileDragEvent.End });
    expect(end).toHaveBeenCalledOnce();
    incoming.emit('file-drag', { generation: latest, event: FileDragEvent.End });
    expect(end).toHaveBeenCalledTimes(2);
  });
});
