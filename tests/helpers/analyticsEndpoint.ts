import { vi } from 'vitest';

// Only suites exercising a configured transport opt in to this reserved domain.
vi.mock('../../src/shared/analytics/constants', async importOriginal => {
  const constants = await importOriginal<typeof import('../../src/shared/analytics/constants')>();
  return {
    ...constants,
    LogReporterEndpoint: { ...constants.LogReporterEndpoint, Active: 'https://analytics.example.test/events' },
  };
});
