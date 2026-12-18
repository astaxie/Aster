import { describe, expect, test } from 'vitest';

import { AppleReadError, runJxa } from './runJxa';

// Exercise the real JXA transport without sending Apple events or requesting access.
describe.runIf(process.platform === 'darwin')('runJxa', () => {
  const signal = new AbortController().signal;

  test('preserves JSON text and timestamps through stdin', async () => {
    const input = { query: '"你好" 🌍\n', date: '2026-01-01T08:00:00.123+08:00' };
    const result = await runJxa('return { query: input.query, date: new Date(input.date).toISOString() };', input, signal);
    expect(result).toEqual({ query: input.query, date: '2026-01-01T00:00:00.123Z' });
  });

  test.each([
    ['-1743', AppleReadError.Denied],
    [-1744, AppleReadError.Denied],
    [-1712, AppleReadError.Timeout],
    [-1, AppleReadError.Failed],
  ])('maps Apple event error %s without exposing the error payload', async (number, expected) => {
    const failure = runJxa('throw { errorNumber: input, message: "private" };', number, signal);
    await expect(failure).rejects.toThrow(new Error(expected));
  });

  test('stops an in-flight script when its call is cancelled', async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 100);
    try {
      await expect(runJxa('delay(20); return "completed";', {}, controller.signal))
        .rejects.toThrow(new Error(AppleReadError.Failed));
    } finally {
      clearTimeout(timer);
    }
  });
});
