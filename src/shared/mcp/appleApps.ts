export const AppleApp = {
  Mail: 'apple-mail',
  Calendar: 'apple-calendar',
  Reminders: 'apple-reminders',
} as const;
export type AppleApp = typeof AppleApp[keyof typeof AppleApp];

export const APPLE_MCP_COMMAND = 'aster-apple-app';

export function isAppleApp(id: unknown): id is AppleApp {
  return Object.values(AppleApp).some(app => app === id);
}
