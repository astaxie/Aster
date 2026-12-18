import { afterEach, describe, expect, test, vi } from 'vitest';

import { copyTextToClipboard } from './clipboard';

describe('copyTextToClipboard', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('prefers the desktop clipboard bridge over the renderer clipboard API', async () => {
    const desktopWriteText = vi.fn().mockResolvedValue({ success: true });
    const navigatorWriteText = vi.fn();

    vi.stubGlobal('window', {
      aster: {
        clipboard: {
          writeText: desktopWriteText,
        },
      },
    });
    vi.stubGlobal('navigator', {
      clipboard: {
        writeText: navigatorWriteText,
      },
    });

    await expect(copyTextToClipboard('# copied artifact')).resolves.toBe(true);
    expect(desktopWriteText).toHaveBeenCalledWith('# copied artifact');
    expect(navigatorWriteText).not.toHaveBeenCalled();
  });
});
