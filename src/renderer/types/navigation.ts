export const MainView = {
  Cowork: 'cowork',
  Marketplace: 'marketplace',
  Experts: 'experts',
  Teams: 'teams',
  Kits: 'kits',
  Skills: 'skills',
  Connectors: 'mcp',
  ScheduledTasks: 'scheduledTasks',
  Library: 'library',
  Bots: 'bots',
  PluginPanel: 'pluginPanel',
} as const;
export type MainView = typeof MainView[keyof typeof MainView];
