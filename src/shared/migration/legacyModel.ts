import { modelPresetModelId, parseModelPresetModelId } from '../modelPresets/constants';
import { LEGACY_DESKTOP_PROVIDERS, OpenClawProviderId } from '../providers/constants';

/** Only upgrade built-in presets. User providers can have models with the same names. */
export function upgradeDesktopModelRef(ref: string, delimiter: '/' | '::' = '/'): string {
  const separator = ref.indexOf(delimiter);
  const previous = separator < 0 ? '' : ref.slice(0, separator);
  const provider = LEGACY_DESKTOP_PROVIDERS.get(previous) ?? previous;
  const model = separator < 0 ? ref : ref.slice(separator + delimiter.length);
  const preset = !model.includes('/') && (!provider || provider === OpenClawProviderId.AsterServer || provider === OpenClawProviderId.Aster)
    ? parseModelPresetModelId(model) : null;
  const current = preset ? modelPresetModelId(preset) : model;
  return separator < 0 ? current : provider + delimiter + current;
}
