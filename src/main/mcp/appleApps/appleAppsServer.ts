import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

import { isAppleApp } from '../../../shared/mcp/appleApps';
import { setLanguage } from '../../i18n';
import { createAppleAppsServer } from './tools';

const [, , app, language] = process.argv;
if (process.platform !== 'darwin' || !isAppleApp(app)) {
  process.exitCode = 1;
} else {
  setLanguage(language === 'en' ? 'en' : 'zh');
  const server = createAppleAppsServer(app);
  void server.connect(new StdioServerTransport()).catch(() => {
    console.error('[AppleApps] Failed to start the MCP server');
    process.exitCode = 1;
  });
}
