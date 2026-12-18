// @vitest-environment happy-dom
import { afterEach, expect, test, vi } from 'vitest';

import { LegacyDesktop } from '../../shared/migration/legacyDesktop';
import { migrateLegacyWebStorage } from './legacyWebStorage';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

test('moves only known preferences and drafts, keeping newer values on retry', () => {
  const draft = ':markdown-draft:v1:/project/notes.md';
  const other = LegacyDesktop.Id + '.extension';
  localStorage.setItem(LegacyDesktop.ShortId + '-language', 'zh');
  localStorage.setItem(LegacyDesktop.Id + draft, 'unsaved content');
  localStorage.setItem(LegacyDesktop.ShortId + '-theme', 'dark');
  localStorage.setItem('aster-theme', 'light');
  localStorage.setItem(other, 'untouched');

  migrateLegacyWebStorage(window);
  migrateLegacyWebStorage(window);

  expect(localStorage.getItem('aster-language')).toBe('zh');
  expect(localStorage.getItem('aster' + draft)).toBe('unsaved content');
  expect(localStorage.getItem(LegacyDesktop.Id + draft)).toBeNull();
  expect(localStorage.getItem('aster-theme')).toBe('light');
  expect(localStorage.getItem(LegacyDesktop.ShortId + '-theme')).toBeNull();
  expect(localStorage.getItem(other)).toBe('untouched');
});

test('retains a draft for the next startup if writing to storage fails', () => {
  const draft = ':markdown-draft:v1:/project/notes.md';
  localStorage.setItem(LegacyDesktop.ShortId + draft, 'unsaved content');
  vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => {
    throw new Error('Storage full');
  });

  migrateLegacyWebStorage(window);
  expect(localStorage.getItem(LegacyDesktop.ShortId + draft)).toBe('unsaved content');
  migrateLegacyWebStorage(window);
  expect(localStorage.getItem('aster' + draft)).toBe('unsaved content');
});
