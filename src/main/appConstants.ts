import { DesktopBrand } from '../shared/app/constants';
import { LegacyDesktop } from '../shared/migration/legacyDesktop';

export const APP_NAME = DesktopBrand.Name;
export const APP_ID = DesktopBrand.Id;
export const APP_USER_MODEL_ID = DesktopBrand.BundleId;
export const APP_PROTOCOL_PREFIX = `${APP_ID}://`;
export const APP_ACTIVATION_LINKS: ReadonlySet<string> = new Set([
  APP_PROTOCOL_PREFIX,
  `${APP_PROTOCOL_PREFIX}/`,
  `${APP_PROTOCOL_PREFIX}open`,
  `${APP_PROTOCOL_PREFIX}open/`,
]);
export const APP_ATTENTION_BADGE_COLOR = '#FF3B30';
export const DB_FILENAME = 'aster.sqlite';
export const LEGACY_DATABASE_FILE = `${LegacyDesktop.Id}.sqlite`;
export const APP_UPDATE_DOWNLOAD_DIR_NAME = 'updates';
export const APP_UPDATE_FILE_PREFIX = `${APP_ID}-update-`;
