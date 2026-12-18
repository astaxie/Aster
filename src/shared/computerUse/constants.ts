import { ASK_USER_QUESTION_TIMEOUT_MS } from '../cowork/constants';
import type { LocalizedText } from '../kit/constants';
import { MarketplaceArchive, marketplaceArchiveUrl } from '../marketplace/constants';

export const ComputerUseKitId = {
  BuiltIn: 'computer-use',
} as const;
export type ComputerUseKitId = typeof ComputerUseKitId[keyof typeof ComputerUseKitId];

export const ComputerUseSkillId = {
  BuiltIn: 'computer-use',
} as const;
export type ComputerUseSkillId = typeof ComputerUseSkillId[keyof typeof ComputerUseSkillId];

/** The MCP server name; OpenClaw names its tools `computer-use__<tool>`. */
export const ComputerUseMcpServerName = {
  BuiltIn: 'computer-use',
} as const;
export type ComputerUseMcpServerName =
  typeof ComputerUseMcpServerName[keyof typeof ComputerUseMcpServerName];

/**
 * Per-tool-call timeout for the built-in Computer Use MCP server.
 * Must exceed `/askuser` per-app approval wait (`ASK_USER_QUESTION_TIMEOUT_MS`)
 * plus post-approval action / `wait_for_text` (up to 45s) execution headroom so
 * DSH's `dsh-mcp-client` does not abort Computer Use calls at its 60s default.
 */
export const COMPUTER_USE_MCP_TOOL_CALL_TIMEOUT_MS = ASK_USER_QUESTION_TIMEOUT_MS + 60_000;

// The macOS skill bundle only carries SKILL.md, so the arm64 and x64 runtimes share it.
export const ComputerUseKitBundle = {
  MacOS: marketplaceArchiveUrl(MarketplaceArchive.Kits, 'computer-use-macos'),
  WindowsX64: marketplaceArchiveUrl(MarketplaceArchive.Kits, 'computer-use-win-x64'),
} as const;
export type ComputerUseKitBundle =
  typeof ComputerUseKitBundle[keyof typeof ComputerUseKitBundle];

export const ComputerUseKitBundleIntegrity = {
  MacOS: {
    Sha256: 'd02675cb365ed908f307f09c5705533df07ac5357d5c5dd66468de759c6531ac',
    SizeBytes: 2754,
  },
  WindowsX64: {
    Sha256: '0b1b5b6a3b869ffd92a080753eed456566da58b74ceaaa9697f0f6c8059d3e7d',
    SizeBytes: 3145,
  },
} as const;
export type ComputerUseKitBundleIntegrity =
  typeof ComputerUseKitBundleIntegrity[keyof typeof ComputerUseKitBundleIntegrity];

export const ComputerUseKitMetadata = {
  Name: {
    en: 'Computer Use',
    zh: '电脑操作',
  } satisfies LocalizedText,
  Description: {
    en: 'Control local desktop applications with screenshots, accessibility text, clicks, typing, scrolling, and app launching.',
    zh: '通过截图、可访问性文本、点击、输入、滚动和应用启动来操作本地桌面应用。',
  } satisfies LocalizedText,
  SkillName: {
    en: 'Computer Use',
    zh: '电脑操作',
  } satisfies LocalizedText,
  SkillDescription: {
    en: 'Use Aster Computer Use tools to inspect and control local desktop applications.',
    zh: '使用 Aster 电脑操作工具检查和操作本地桌面应用。',
  } satisfies LocalizedText,
} as const;
