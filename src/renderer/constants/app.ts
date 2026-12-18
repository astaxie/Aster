import { DesktopBrand } from '../../shared/app/constants';
import { LegacyDesktop } from '../../shared/migration/legacyDesktop';

export const APP_NAME = DesktopBrand.Name;
export const APP_ID = DesktopBrand.Id;
export const EXPORT_FORMAT_TYPE = 'aster.providers';
// The original header is authenticated, so imports must retain its exact type.
export const LEGACY_EXPORT_FORMAT_TYPE = `${LegacyDesktop.Id}.providers` as const;

export const isProviderExportType = (value: unknown): boolean =>
  value === EXPORT_FORMAT_TYPE || value === LEGACY_EXPORT_FORMAT_TYPE;
