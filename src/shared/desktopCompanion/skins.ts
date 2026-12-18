import { CompanionSkinId, DEFAULT_COMPANION_SKIN, DesktopCompanionSize } from './constants';

export const CompanionSkinKind = {
  /** The Aster icon on a disc; task status appears in a small badge. */
  Brand: 'brand',
  Image: 'image',
} as const;
export type CompanionSkinKind = typeof CompanionSkinKind[keyof typeof CompanionSkinKind];

export interface CompanionSkin {
  id: CompanionSkinId;
  nameKey: string;
  kind: CompanionSkinKind;
  /** Relative to the companion page; null unless the kind is image. */
  asset: string | null;
  /** Optional Codex-compatible pet.json manifest path (relative to companion page). */
  petManifest?: string;
  /** Accent used for skin selection highlights. */
  accent: string;
}

function petSkin(id: CompanionSkinId, nameKey: string, accent: string): CompanionSkin {
  return {
    id,
    nameKey,
    kind: CompanionSkinKind.Image,
    asset: `./desktop-companion/skins/${id}.webp`,
    petManifest: `./desktop-companion/pets/${id}/pet.json`,
    accent,
  };
}

const defaultSkin = petSkin(DEFAULT_COMPANION_SKIN, 'desktopCompanionSkinNova', '#568AF0');

export const COMPANION_SKINS: readonly CompanionSkin[] = [
  defaultSkin,
  petSkin(CompanionSkinId.Pip, 'desktopCompanionSkinPip', '#ECAA53'),
  petSkin(CompanionSkinId.Taro, 'desktopCompanionSkinTaro', '#9781DF'),
  petSkin(CompanionSkinId.Maple, 'desktopCompanionSkinMaple', '#EC7957'),
  petSkin(CompanionSkinId.Sprout, 'desktopCompanionSkinSprout', '#46BD93'),
  petSkin(CompanionSkinId.Bean, 'desktopCompanionSkinBean', '#BC854D'),
  petSkin(CompanionSkinId.Puff, 'desktopCompanionSkinPuff', '#506DAA'),
  petSkin(CompanionSkinId.Peach, 'desktopCompanionSkinPeach', '#EE80A0'),
  petSkin(CompanionSkinId.Mochi, 'desktopCompanionSkinMochi', '#6F9EA2'),
  { id: CompanionSkinId.Aster, nameKey: 'desktopCompanionSkinAster', kind: CompanionSkinKind.Brand, asset: null, accent: '#516CF1' },
];

export function getCompanionSkin(id: unknown): CompanionSkin {
  return COMPANION_SKINS.find(skin => skin.id === id) ?? defaultSkin;
}

export function normalizeCompanionSkin(value: unknown): CompanionSkinId {
  return getCompanionSkin(value).id;
}

export function skinHasPetAtlas(id: string): boolean {
  const skin = getCompanionSkin(id);
  return skin.kind === CompanionSkinKind.Image && !!skin.petManifest;
}

/** The orb window for a skin. */
export function companionOrbSize(id: string): { width: number; height: number } {
  return getCompanionSkin(id).kind === CompanionSkinKind.Brand ? DesktopCompanionSize.BrandOrb : DesktopCompanionSize.Orb;
}
