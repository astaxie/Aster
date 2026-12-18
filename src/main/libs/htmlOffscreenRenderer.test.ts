import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { HTML_RENDER_LIMITS, HtmlRenderFormat } from '../../shared/dshEngine/hostConstants';
import { NativeImage, nativeImage } from '../desktop/images';
import { type HtmlRenderJob,renderHtmlFilesOffscreen } from './htmlOffscreenRenderer';

const windowApi = vi.hoisted(() => ({
  setContentSize: vi.fn(),
  loadURL: vi.fn(),
  destroy: vi.fn(),
  webContents: { executeJavaScript: vi.fn(), capturePage: vi.fn() },
}));

vi.mock('@desktop', () => ({
  BrowserWindow: class {
    constructor() { Object.assign(this, windowApi); }
    isDestroyed(): boolean { return windowApi.destroy.mock.calls.length > 0; }
  },
}));

describe('HTML offscreen snapshots', () => {
  let dir: string;
  let job: HtmlRenderJob;

  beforeEach(async () => {
    vi.resetAllMocks();
    dir = await mkdtemp(join(tmpdir(), 'aster-snapshot-'));
    job = {
      htmlPath: join(dir, 'page.html'), outputPath: join(dir, 'out.png'),
      width: 10, height: 8, fullPage: true, format: HtmlRenderFormat.Png, quality: 86, waitMs: 0,
    };
    windowApi.webContents.executeJavaScript.mockResolvedValue({ width: 10, height: 12 });
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  test('resizes a full-page Retina snapshot and resets the viewport for the next job', async () => {
    const second = { ...job, width: 6, fullPage: false, format: HtmlRenderFormat.Jpeg, outputPath: join(dir, 'out.jpg') };
    const retina = nativeImage.createFromBitmap(Buffer.alloc(20 * 24 * 4, 255), { width: 20, height: 24 });
    const regular = retina.resize({ width: 6, height: 8 });
    windowApi.webContents.capturePage.mockResolvedValueOnce(retina).mockResolvedValueOnce(regular);

    const results = await renderHtmlFilesOffscreen([job, second]);
    expect(windowApi.setContentSize.mock.calls).toEqual([[10, 8], [10, 12], [6, 8]]);
    expect(windowApi.webContents.capturePage.mock.calls).toEqual([
      [{ x: 0, y: 0, width: 10, height: 12 }, { outputWidth: 10 }],
      [{ x: 0, y: 0, width: 6, height: 8 }, { outputWidth: 6 }],
    ]);
    const png = await readFile(job.outputPath);
    expect(nativeImage.createFromBuffer(png).getSize()).toEqual({ width: 10, height: 12 });
    expect(results[0]).toMatchObject({ width: 10, height: 12, bytes: png.length });
    expect(await readFile(second.outputPath)).toEqual(regular.toJPEG(second.quality));
    expect(windowApi.destroy).toHaveBeenCalledOnce();
  });

  test('caps the page height and rejects empty native images', async () => {
    windowApi.webContents.executeJavaScript.mockResolvedValue({ height: Number.MAX_SAFE_INTEGER });
    windowApi.webContents.capturePage.mockResolvedValue(new NativeImage());
    await expect(renderHtmlFilesOffscreen([job])).rejects.toThrow('empty image data');
    expect(windowApi.setContentSize).toHaveBeenLastCalledWith(job.width, HTML_RENDER_LIMITS.MaxDimension * 3);
    expect(windowApi.destroy).toHaveBeenCalledOnce();
  });

  test('cancelling a pending snapshot discards the result and destroys the window once', async () => {
    const controller = new AbortController();
    windowApi.webContents.capturePage.mockImplementation(() => {
      controller.abort();
      return nativeImage.createFromBitmap(Buffer.alloc(4), { width: 1, height: 1 });
    });
    await expect(renderHtmlFilesOffscreen([job], controller.signal)).rejects.toThrow('aborted');
    await expect(readFile(job.outputPath)).rejects.toMatchObject({ code: 'ENOENT' });
    expect(windowApi.destroy).toHaveBeenCalledOnce();
  });
});
