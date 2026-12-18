import { describe, expect, test } from 'vitest';

import { resolveAccountService } from './accountService';

const service = {
  apiOrigin: 'https://api.example.org',
  loginUrl: 'https://accounts.example.org/sign-in',
  termsUrl: 'https://example.org/terms',
};

describe('Aster account configuration', () => {
  test('uses the login origin for account pages and normalizes the API origin', () => {
    expect(resolveAccountService({ ...service, apiOrigin: `${service.apiOrigin}/` })).toEqual({
      ...service,
      portalOrigin: 'https://accounts.example.org',
    });
  });

  test.each([
    { apiOrigin: '' },
    { loginUrl: '' },
    { termsUrl: '' },
    { apiOrigin: 'https://example.org/api' },
    { loginUrl: 'https://user@example.org/login' },
    { loginUrl: 'http://example.org/login' },
    { termsUrl: 'not a URL' },
  ])('keeps sign-in off for incomplete or invalid settings %o', invalid => {
    expect(resolveAccountService({ ...service, ...invalid })).toBeNull();
  });
});
