import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';

import { BrowserWindow } from '@desktop';

import {
  HTML_RENDER_LIMITS,
  HtmlRenderFormat,
} from '../../shared/dshEngine/hostConstants';

export interface HtmlRenderJob {
  htmlPath: string;
  outputPath: string;
  width: number;
  height: number;
  fullPage: boolean;
  format: HtmlRenderFormat;
  quality: number;
  waitMs: number;
}

export interface HtmlRenderItemResult {
  htmlPath: string;
  outputPath: string;
  width: number;
  height: number;
  bytes: number;
  format: HtmlRenderFormat;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new Error('HTML offscreen rendering was aborted.');
  }
}

async function waitForPageReady(win: BrowserWindow, waitMs: number): Promise<{ width: number; height: number }> {
  const measured = await win.webContents.executeJavaScript(
    `(async () => {
      try {
        if (document.fonts && document.fonts.ready) {
          await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2000))]);
        }
      } catch {}
      const imgs = Array.from(document.images || []);
      await Promise.all(imgs.map(img => img.complete ? Promise.resolve() : new Promise(resolve => {
        const done = () => resolve(undefined);
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
        setTimeout(done, 2000);
      })));
      // Hidden WebViews can suspend animation frames indefinitely.
      await Promise.race([
        new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))),
        new Promise(r => setTimeout(r, 100)),
      ]);
      if (${waitMs} > 0) await new Promise(r => setTimeout(r, ${waitMs}));
      const docEl = document.documentElement;
      const body = document.body;
      const width = Math.max(docEl ? docEl.scrollWidth : 0, body ? body.scrollWidth : 0, window.innerWidth || 0);
      const height = Math.max(docEl ? docEl.scrollHeight : 0, body ? body.scrollHeight : 0, window.innerHeight || 0);
      return { width, height };
    })()`,
    true,
  ) as { width?: number; height?: number } | null;

  return {
    width: typeof measured?.width === 'number' && measured.width > 0 ? Math.ceil(measured.width) : 0,
    height: typeof measured?.height === 'number' && measured.height > 0 ? Math.ceil(measured.height) : 0,
  };
}

/** Reuse a hidden WebView for a batch, keeping exports independent of display scale. */
export async function renderHtmlFilesOffscreen(
  jobs: readonly HtmlRenderJob[],
  signal?: AbortSignal,
): Promise<HtmlRenderItemResult[]> {
  if (jobs.length === 0) return [];
  throwIfAborted(signal);

  const initialWidth = jobs[0].width;
  const initialHeight = jobs[0].height;
  const win = new BrowserWindow({
    show: false,
    width: initialWidth,
    height: initialHeight,
    useContentSize: true,
    enableLargerThanScreen: true,
    frame: false,
    backgroundColor: '#ffffff',
  });

  const abortListener = () => {
    if (!win.isDestroyed()) {
      win.destroy();
    }
  };
  signal?.addEventListener('abort', abortListener, { once: true });

  const results: HtmlRenderItemResult[] = [];

  try {
    for (const job of jobs) {
      throwIfAborted(signal);
      win.setContentSize(job.width, job.height);
      const fileUrl = pathToFileURL(job.htmlPath).toString();
      await win.loadURL(fileUrl);
      throwIfAborted(signal);

      const measured = await waitForPageReady(win, job.waitMs);
      throwIfAborted(signal);

      const captureHeight = job.fullPage
        ? Math.min(
          Math.max(job.height, measured.height || job.height),
          HTML_RENDER_LIMITS.MaxDimension * 3,
        )
        : job.height;

      if (job.fullPage && captureHeight !== job.height) {
        win.setContentSize(job.width, captureHeight);
        await waitForPageReady(win, 0);
        throwIfAborted(signal);
      }

      const size = { width: job.width, height: captureHeight };
      const captured = await win.webContents.capturePage({ x: 0, y: 0, ...size }, { outputWidth: job.width });
      throwIfAborted(signal);
      if (captured.isEmpty()) {
        throw new Error(`Offscreen capture returned empty image data for ${job.htmlPath}`);
      }
      const actual = captured.getSize();
      const image = actual.width === size.width && actual.height === size.height
        ? captured
        : captured.resize({ ...size, quality: 'best' });
      const buffer = job.format === HtmlRenderFormat.Jpeg ? image.toJPEG(job.quality) : image.toPNG();
      await fs.mkdir(path.dirname(job.outputPath), { recursive: true });
      await fs.writeFile(job.outputPath, buffer);

      results.push({
        htmlPath: job.htmlPath,
        outputPath: job.outputPath,
        width: job.width,
        height: captureHeight,
        bytes: buffer.byteLength,
        format: job.format,
      });
    }

    return results;
  } finally {
    signal?.removeEventListener('abort', abortListener);
    if (!win.isDestroyed()) {
      win.destroy();
    }
  }
}
