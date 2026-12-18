import { DesktopBrand } from '../app/constants';

/** On-disk identifiers used by earlier desktop releases. */
export const LegacyDesktop = {
  Id: 'lobsterai',
  ShortId: 'lobster',
  Name: 'LobsterAI',
  Bee: 'netease-bee',
  Mail: 'netease-mail',
  MailName: 'NetEase Mail',
} as const;

// Older IM sessions include a provider label in the stored title. Strip it before display.
export const LegacyImTitlePrefixes = {
  Nim: ['[NetEase IM]', 'NetEase IM-'],
  Bee: ['[NetEase Bee]', '[Netease Bee]'],
  Email: ['[龙虾邮箱]', '[clawEmail]'],
} as const;

export const LEGACY_DSH_BUNDLES = [
  `@${LegacyDesktop.Id}/dsh-bundle`,
  `@${LegacyDesktop.Id}/dsh-channels`,
] as const;

const legacySessionPrefix = new RegExp(`^((?:agent:[^:]+:)?)${LegacyDesktop.Id}:`);

/** Normalize only the namespace when parsing a key. Stored session IDs stay stable. */
export function normalizeManagedSessionKey(key: string): string {
  return key.replace(legacySessionPrefix, `$1${DesktopBrand.Id}:`);
}
