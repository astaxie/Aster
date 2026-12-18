import { DesktopBrand } from '../../shared/app/constants';
import { LegacyDesktop } from '../../shared/migration/legacyDesktop';

const namespaces = [LegacyDesktop.Id, LegacyDesktop.ShortId];
const preferenceSuffixes = new Set([
  '-language', '-theme', '-theme-appearance', '-theme-id', '.agentOnboardingMeta.v1',
  '.model-thinking-levels', '.ownership.pending.v1', '.skill-picker-recent',
  '.skip-model-switch-confirm', ':sessionLiveTelemetryVisible',
]);

/** Run in the trusted page preload, before theme selection and draft recovery. */
export function migrateLegacyWebStorage(page: Pick<Window, 'localStorage'>): void {
  try {
    const storage = page.localStorage;
    for (const key of Object.keys(storage)) {
      const namespace = namespaces.find(prefix => key.startsWith(prefix));
      if (!namespace) continue;
      const suffix = key.slice(namespace.length);
      if (!preferenceSuffixes.has(suffix) && !suffix.startsWith(':markdown-draft:v1:')
        && !suffix.startsWith(':node-deployment-project-directory:')) continue;

      const target = DesktopBrand.Id + suffix;
      const value = storage.getItem(key);
      if (value === null) continue;
      if (storage.getItem(target) === null) storage.setItem(target, value);
      // An old draft must not reappear after the user clears its newer version.
      storage.removeItem(key);
    }
  } catch {
    // Storage may be disabled or full. A failed write leaves the original draft available for a retry.
  }
}
