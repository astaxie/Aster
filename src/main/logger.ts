import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { format } from 'node:util';

import { app } from './desktop/app';
import { configureRemoteLogSink } from './remote/remoteLogSink';

const LOG_RETENTION_DAYS = 7;
const LOG_MAX_SIZE = 80 * 1024 * 1024;
let initialized = false;
let activeFile = '';
let bytesWritten = 0;

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function logDir(): string {
  return process.platform === 'darwin'
    ? path.join(os.homedir(), 'Library', 'Logs', app.getName())
    : path.join(app.getPath('userData'), 'logs');
}

function append(level: string, args: unknown[]): void {
  // stdout exclusively carries the GPUI host protocol.
  const message = format(...args);
  process.stderr.write(`${message}\n`);
  const line = `[${new Date().toISOString().slice(0, -1).replace('T', ' ')}] [${level}] ${message}\n`;
  const file = getLogFilePath();
  const bytes = Buffer.byteLength(line);
  try {
    if (file !== activeFile) {
      fs.mkdirSync(logDir(), { recursive: true });
      bytesWritten = fs.statSync(file, { throwIfNoEntry: false })?.size ?? 0;
      activeFile = file;
    }
    if (bytesWritten > 0 && bytesWritten + bytes > LOG_MAX_SIZE) {
      fs.renameSync(file, file.replace(/\.log$/, '.old.log'));
      bytesWritten = 0;
    }
    fs.appendFileSync(file, line, { mode: 0o600 });
    bytesWritten += bytes;
  } catch {
    // Recover the file position on the next write if a log is removed or storage fills up.
    activeFile = '';
  }
}

export function initLogger(): void {
  if (initialized) return;
  initialized = true;
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    console[level] = (...args: unknown[]) => append(level === 'log' ? 'info' : level, args);
  }
  try {
    configureRemoteLogSink(logDir());
    pruneOldLogs();
  } catch (error) {
    console.warn('[Logger] Failed to initialize log directory', error);
  }
  console.info(`[Logger] Aster started (${process.platform} ${process.arch})`);
}

/** Delete daily main-*.log files whose mtime exceeds the retention window. */
function pruneOldLogs(): void {
  const dir = logDir();
  if (!fs.existsSync(dir)) return;

  const cutoffMs = Date.now() - LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000;

  for (const file of fs.readdirSync(dir)) {
    if (!/^main-\d{4}-\d{2}-\d{2}(\.old)?\.log$/.test(file)) continue;
    const filePath = path.join(dir, file);
    try {
      if (fs.statSync(filePath).mtimeMs < cutoffMs) {
        fs.unlinkSync(filePath);
      }
    } catch {
      // ignore individual failures
    }
  }
}

/**
 * Get today's log file path (for display / open-in-folder).
 */
export function getLogFilePath(): string {
  return path.join(logDir(), `main-${todayStr()}.log`);
}

/**
 * Return archive entries for all daily main log files within the last 7 days.
 * Suitable for passing directly to exportLogsZip.
 */
export function getRecentMainLogEntries(): Array<{ archiveName: string; filePath: string }> {
  const dir = logDir();
  if (!fs.existsSync(dir)) return [];

  const cutoffMs = Date.now() - LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000;

  return fs.readdirSync(dir)
    .filter((f) => /^main-\d{4}-\d{2}-\d{2}(\.old)?\.log$/.test(f) || /^remote(?:\.old)?\.log$/.test(f))
    .map((f) => ({ archiveName: f, filePath: path.join(dir, f) }))
    .filter(({ filePath }) => {
      try {
        return fs.statSync(filePath).mtimeMs >= cutoffMs;
      } catch {
        return false;
      }
    })
    .sort((a, b) => a.archiveName.localeCompare(b.archiveName));
}
