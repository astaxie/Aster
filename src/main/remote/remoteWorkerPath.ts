import fs from 'fs';
import path from 'path';

export const RemoteWorkerFile = {
  FileSnapshot: 'remoteFileSnapshotWorker.cjs',
  WorkbookPreview: 'remoteWorkbookPreviewWorker.js',
  Projection: 'remoteProjectionWorker.js',
  LiveProjection: 'remoteLiveProjectionWorker.js',
  Network: 'remoteNetworkWorker.js',
  DisplayHealth: 'remoteDisplayHealthWorker.js',
  SecurityJournal: 'remoteSecurityJournalWorker.js',
  ImportSnapshot: 'remoteImportSnapshotWorker.js',
  HistoryGuard: 'remoteHistoryGuardWorker.cjs',
} as const;

/** esbuild emits workers beside main.js. tsc emits them beside their unbundled callers. */
export function remoteWorkerPath(
  filename: typeof RemoteWorkerFile[keyof typeof RemoteWorkerFile],
  directory = __dirname,
  developmentApp = process.env.ASTER_PACKAGED !== '1',
): string {
  const bundled = path.join(directory, filename);
  // A dev rebuild can leave only the tsc output while the host is still running.
  // Resolve file workers at launch so subsequent captures can recover in that window.
  if (developmentApp && path.basename(directory) === 'dist-desktop'
    && (filename === RemoteWorkerFile.FileSnapshot || filename === RemoteWorkerFile.WorkbookPreview)
    && !fs.existsSync(bundled)) {
    const compiled = path.join(directory, 'main', 'remote', filename);
    if (fs.existsSync(compiled)) return compiled;
  }
  return bundled;
}
