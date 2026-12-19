export const SkillIpcChannel = {
  SetEnabled: 'skills:setEnabled',
  Download: 'skills:download',
  Upgrade: 'skills:upgrade',
  FetchMarketplace: 'skills:fetchMarketplace',
} as const;

export interface SetSkillEnabledRequest {
  id: string;
  enabled: boolean;
  disconnectConnector?: boolean;
}

/**
 * Why OpenClaw will not auto-load a skill from its SKILL.md. Its loader skips
 * a skill whose frontmatter cannot be parsed or has no description, so the
 * skills manager flags these instead of showing them as working.
 */
export const SkillLoadIssue = {
  InvalidFrontmatter: 'invalid_frontmatter',
  MissingDescription: 'missing_description',
} as const;
export type SkillLoadIssue = typeof SkillLoadIssue[keyof typeof SkillLoadIssue];

export const CoreSkillId = {
  Docx: 'docx',
  WebSearch: 'web-search',
  Xlsx: 'xlsx',
  Pptx: 'pptx',
  Pdf: 'pdf',
  ImageProcessing: 'aster-image-processing',
  FrontendDesign: 'frontend-design',
  Email: 'imap-smtp-email',
  SkillCreator: 'skill-creator',
} as const;
export type CoreSkillId = typeof CoreSkillId[keyof typeof CoreSkillId];

/** Bundled scenario skills shown in the home showcase. They are enabled by default but remain user-toggleable. */
export const FeaturedSkillId = {
  BrandShortfilmRemix: 'brand-shortfilm-remix',
  MarketingGrowth: 'marketing-growth',
  ReferenceVideoRemix: 'reference-video-remix',
  LocalShopVideoCampaign: 'local-shop-video-campaign',
  OpcVideoSalesKit: 'opc-video-sales-kit',
  VideoRemixBatch: 'video-remix-batch',
  StockWatch: 'stock-watch',
} as const;
export type FeaturedSkillId = typeof FeaturedSkillId[keyof typeof FeaturedSkillId];

export const EMAIL_SKILL_CONFIG_DIR_NAME = 'email-skill';
export const SKIN_PACK_RESOURCE_DIR_NAME = 'skin-pack';
