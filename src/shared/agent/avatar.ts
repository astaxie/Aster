import { LegacyDesktop } from '../migration/legacyDesktop';

export const AgentAvatarIconFormat = {
  Svg: 'agent-avatar-svg',
} as const;

export type AgentAvatarIconFormat = typeof AgentAvatarIconFormat[keyof typeof AgentAvatarIconFormat];

export const AgentAvatarIconSeparator = {
  Value: ':',
} as const;

export const RemoteExpertAvatar = {
  Default: 'expert_default_v1',
  UrlPrefix: 'expert_url_v1_',
} as const;

export function isRemoteExpertImageKey(value: string): boolean {
  return value.startsWith(RemoteExpertAvatar.UrlPrefix)
    && /^[0-9a-f]{64}$/u.test(value.slice(RemoteExpertAvatar.UrlPrefix.length));
}

export const AgentAvatarSvg = {
  Aster: 'aster',
  Code: 'code',
  Repair: 'repair',
  Briefcase: 'briefcase',
  ShoppingCart: 'shopping-cart',
  Data: 'data',
  Document: 'document',
  Folder: 'folder',
  Tag: 'tag',
  Brain: 'brain',
  GraduationCap: 'graduation-cap',
  Books: 'books',
  Experiment: 'experiment',
  Diagnosis: 'diagnosis',
  Scales: 'scales',
  Translation: 'translation',
  TranslationAlt: 'translation-alt',
  Creation: 'creation',
  Artboard: 'artboard',
  Music: 'music',
  Entertainment: 'entertainment',
  Headphones: 'headphones',
  Inspiration: 'inspiration',
  Lightning: 'lightning',
  Travel: 'travel',
  Fitness: 'fitness',
  Meditation: 'meditation',
  Heart: 'heart',
  PottedPlant: 'potted-plant',
  Pet: 'pet',
} as const;

export type AgentAvatarSvg = typeof AgentAvatarSvg[keyof typeof AgentAvatarSvg];

export interface DesignedAgentAvatar {
  svg: AgentAvatarSvg;
}

const AGENT_AVATAR_PART_COUNT = 2;

const AGENT_AVATAR_SVGS = new Set<string>(Object.values(AgentAvatarSvg));

export const DefaultAgentAvatar = {
  svg: AgentAvatarSvg.Aster,
} as const satisfies DesignedAgentAvatar;

export const isAgentAvatarSvg = (value: string): value is AgentAvatarSvg => {
  return AGENT_AVATAR_SVGS.has(value);
};

export const encodeAgentAvatarIcon = (avatar: DesignedAgentAvatar): string => {
  return [
    AgentAvatarIconFormat.Svg,
    avatar.svg,
  ].join(AgentAvatarIconSeparator.Value);
};

export const DefaultAgentAvatarIcon = encodeAgentAvatarIcon(DefaultAgentAvatar);

export const parseAgentAvatarIcon = (value: string | null | undefined): DesignedAgentAvatar | null => {
  const normalized = value?.trim() ?? '';
  if (!normalized) return null;

  const parts = normalized.split(AgentAvatarIconSeparator.Value);
  if (parts.length !== AGENT_AVATAR_PART_COUNT) return null;

  const [format, svg] = parts;
  if (format !== AgentAvatarIconFormat.Svg) return null;
  if (svg === LegacyDesktop.ShortId) return DefaultAgentAvatar;
  if (!isAgentAvatarSvg(svg)) return null;

  return { svg };
};

export const normalizeAgentAvatarIcon = (value: string | null | undefined): string => {
  const normalized = value?.trim() ?? '';
  const imageUrl = parseAgentAvatarImageUrl(normalized);
  if (imageUrl) return imageUrl;
  const avatar = parseAgentAvatarIcon(normalized);
  if (avatar) return encodeAgentAvatarIcon(avatar);
  return DefaultAgentAvatarIcon;
};

export function parseAgentAvatarImageUrl(value: string | null | undefined): string | null {
  const normalized = value?.trim() ?? '';
  // Resolve saved desktop avatars to a bundled filename before an <img> sees them.
  const legacy = /^https:\/\/[a-z0-9.-]+\/([0-9a-f]{32}\.webp)$/u.exec(normalized);
  if (legacy) return `marketplace/experts/${legacy[1]}`;
  return /^marketplace\/experts\/[a-z0-9_-]{1,100}\.(webp|png|jpe?g)$/u.test(normalized) ? normalized : null;
}
