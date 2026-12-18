import { LegacyDesktop } from '../migration/legacyDesktop';

export const AsterRequestCapability = {
  OptionsV1: 'aster-options-v1',
} as const;

export type AsterRequestCapability =
  typeof AsterRequestCapability[keyof typeof AsterRequestCapability];

export const ASTER_REQUEST_OPTIONS_FIELD = 'aster_options';
export const ASTER_REQUEST_OPTIONS_VERSION = 1;
const PREVIOUS_OPTIONS_V1 = LegacyDesktop.Id + '-options-v1';

const ASTER_REQUEST_CAPABILITY_VALUES = new Set<string>(
  Object.values(AsterRequestCapability),
);

export const parseAsterRequestCapabilities = (
  value: unknown,
): AsterRequestCapability[] | undefined => {
  if (!Array.isArray(value)) return undefined;

  const result: AsterRequestCapability[] = [];
  const seen = new Set<AsterRequestCapability>();
  for (const raw of value) {
    const candidate = raw === PREVIOUS_OPTIONS_V1 ? AsterRequestCapability.OptionsV1 : raw;
    if (
      typeof candidate !== 'string'
      || !ASTER_REQUEST_CAPABILITY_VALUES.has(candidate)
    ) {
      continue;
    }
    const capability = candidate as AsterRequestCapability;
    if (!seen.has(capability)) {
      seen.add(capability);
      result.push(capability);
    }
  }
  return result.length > 0 ? result : undefined;
};

export const supportsAsterRequestOptionsV1 = (
  capabilities: readonly AsterRequestCapability[] | undefined,
): boolean => capabilities?.includes(AsterRequestCapability.OptionsV1) === true;
