import { ipcMain } from '@desktop';

import { AppIpcChannel, type LinkedPrompt } from '../../../shared/app/constants';
import { APP_ACTIVATION_LINKS, APP_PROTOCOL_PREFIX } from '../../appConstants';

const MAX_ACTIVATION_URL_LENGTH = 8192;
const PROMPT_QUERY = 'prompt=';

export function isAppProtocolArg(value: string): boolean {
  return value.slice(0, APP_PROTOCOL_PREFIX.length).toLowerCase() === APP_PROTOCOL_PREFIX;
}

/** Only an editable text draft can be supplied by an external application. */
function parseActivation(url: string): { text?: string } | null {
  if (url.length > MAX_ACTIVATION_URL_LENGTH) return null;
  const queryIndex = url.indexOf('?');
  const base = queryIndex < 0 ? url : url.slice(0, queryIndex);
  if (!APP_ACTIVATION_LINKS.has(base.toLowerCase())) return null;
  if (queryIndex < 0) return {};
  const query = url.slice(queryIndex + 1);
  if (!query.startsWith(PROMPT_QUERY) || /[&#]/.test(query)) return null;
  try {
    const text = decodeURIComponent(query.slice(PROMPT_QUERY.length).replace(/\+/g, ' '));
    if (!text.trim() || text.includes('\0')) return null;
    return { text };
  } catch {
    return null;
  }
}

interface AppLinkDeps {
  getTarget: () => { send(channel: string): void } | null;
}

export function registerAppLinkHandlers({ getTarget }: AppLinkDeps) {
  // Keep the most recent selection in memory through startup, login and renderer reloads.
  let pending: LinkedPrompt | null = null;
  let sequence = 0;
  ipcMain.handle(AppIpcChannel.GetLinkedPrompt, event => event.sender === getTarget() ? pending : null);
  ipcMain.handle(AppIpcChannel.AcknowledgeLinkedPrompt, (event, id: number) => {
    if (event.sender === getTarget() && pending?.id === id) pending = null;
  });

  return (url: string): boolean => {
    const activation = parseActivation(url);
    if (!activation) return false;
    if (activation.text) {
      pending = { id: ++sequence, text: activation.text };
      getTarget()?.send(AppIpcChannel.LinkedPromptAvailable);
    }
    return true;
  };
}
