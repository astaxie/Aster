import { EventEmitter } from 'events';

import { CompanionCapability } from '../../shared/desktopCompanion/constants';
import { incoming, send } from '../desktop/transport';
import { loadWindowsNative } from './windowsNative';

const WINDOWS_IDLE_POLL_MS = 140;
const FileDragTransport = { Observe: 'observe-file-drag', Event: 'file-drag' } as const;
let nextGeneration = 0;

export const FileDragEvent = { Start: 'drag-start', End: 'drag-end' } as const;

export interface FileDragStart {
  /** Absolute paths when the platform exposes them before the drop (macOS). */
  paths: string[];
}

export interface FileDragMonitor extends EventEmitter {
  readonly capability: CompanionCapability;
  start(): void;
  stop(): void;
}

/** Emits `drag-start` when the user starts dragging files anywhere, and `drag-end` on release. */
export class CompanionFileDragMonitor extends EventEmitter implements FileDragMonitor {
  readonly capability: CompanionCapability;
  private generation = 0;
  private wanted = false;
  private pollTimer: ReturnType<typeof setTimeout> | undefined;
  private dragging = false;

  constructor() {
    super();
    if (process.platform === 'darwin') this.capability = CompanionCapability.Ready;
    else if (process.platform === 'win32') this.capability = loadWindowsNative() ? CompanionCapability.Ready : CompanionCapability.Unsupported;
    else this.capability = CompanionCapability.Unsupported;
  }

  start(): void {
    if (this.capability !== CompanionCapability.Ready || this.wanted) return;
    this.wanted = true;
    if (process.platform === 'darwin') {
      this.generation = ++nextGeneration;
      incoming.on(FileDragTransport.Event, this.handleDrag);
      send({ type: FileDragTransport.Observe, enabled: true, generation: this.generation });
    } else {
      this.pollWindows();
    }
  }

  stop(): void {
    if (!this.wanted) return;
    this.wanted = false;
    clearTimeout(this.pollTimer);
    this.pollTimer = undefined;
    if (this.generation) {
      incoming.off(FileDragTransport.Event, this.handleDrag);
      send({ type: FileDragTransport.Observe, enabled: false, generation: this.generation });
      this.generation = 0;
    }
    this.endDrag();
  }

  // A stop followed immediately by start may leave events in the host's output queue.
  private handleDrag = ({ generation, event, paths }: { generation: number; event: string; paths?: string[] }): void => {
    if (generation !== this.generation) return;
    if (event === FileDragEvent.End) {
      this.endDrag();
    } else if (event === FileDragEvent.Start && !this.dragging && paths?.length) {
      this.dragging = true;
      this.emit(FileDragEvent.Start, { paths } satisfies FileDragStart);
    }
  };

  private endDrag(): void {
    if (!this.dragging) return;
    this.dragging = false;
    this.emit(FileDragEvent.End);
  }

  private pollWindows(): void {
    const native = loadWindowsNative();
    if (!native || !this.wanted) return;
    try {
      const down = native.isLeftButtonDown();
      if (down && !this.dragging && native.isShellDragVisible()) {
        this.dragging = true;
        // Explorer does not expose the dragged paths before the drop; the
        // stage refines its targets from the drag's MIME types on hover.
        this.emit(FileDragEvent.Start, { paths: [] } satisfies FileDragStart);
      } else if (!down) {
        this.endDrag();
      }
    } catch (error) {
      console.warn('[DesktopCompanion] Drag poll failed:', error);
    }
    this.pollTimer = setTimeout(() => this.pollWindows(), WINDOWS_IDLE_POLL_MS);
  }
}
